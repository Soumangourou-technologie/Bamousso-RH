import { Request, Response } from 'express';
import prisma from '../utils/prisma.js';
import { frontendUrl } from '../utils/frontendUrl.js';
import { resend } from '../utils/mailer.js';
import { logger } from '../utils/logger.js';
import { markMissingAbsences } from '../utils/autoAbsence.js';
import crypto from 'node:crypto';
import { Buffer } from 'node:buffer';

/**
 * Les tâches planifiées ne s'exécutent que si CRON_SECRET est défini et fourni,
 * soit par Vercel Cron (Authorization: Bearer <secret>), soit par l'en-tête
 * x-cron-auth (ou ?secret=, gardé pour les planificateurs déjà réglés ainsi).
 * Sans secret configuré, tout appel est refusé.
 */
export function isCronAuthorized(req: Request): boolean {
  const expected = process.env.CRON_SECRET;
  if (!expected) return false;
  const bearer = typeof req.headers.authorization === 'string' && req.headers.authorization.startsWith('Bearer ')
    ? req.headers.authorization.slice(7)
    : undefined;
  const header = typeof req.headers['x-cron-auth'] === 'string' ? req.headers['x-cron-auth'] : undefined;
  const query = typeof req.query.secret === 'string' ? req.query.secret : undefined;
  const given = bearer ?? header ?? query;
  if (!given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Vérifie les abonnements expirants et envoie des alertes.
 * Devrait être appelé par un Cron Job chaque jour.
 */
export const checkSubscriptions = async (req: Request, res: Response) => {
  if (!isCronAuthorized(req)) {
    return res.status(401).json({ message: "Non autorisé" });
  }

  try {
    const now = new Date();
    const twoWeeksFromNow = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);

    // 1. Trouver les entreprises expirant dans moins de 14 jours et toujours ACTIVE
    const expiringCompanies = await prisma.company.findMany({
      where: {
        subscriptionStatus: "ACTIVE",
        subscriptionEndsAt: {
          lte: twoWeeksFromNow,
          gt: now
        }
      },
      include: { users: { where: { role: 'COMPANY_ADMIN' }, take: 1 } }
    });

    for (const company of expiringCompanies) {
      const daysLeft = Math.ceil((new Date(company.subscriptionEndsAt!).getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
      
      // Alerte tous les 2 jours si moins de 14 jours restants
      if (daysLeft % 2 === 0 || daysLeft <= 3) {
        const adminEmail = company.users[0]?.email;
        if (adminEmail) {
          // Un rappel refusé ne doit pas empêcher les suivants ni la suspension des comptes expirés.
          await resend.emails.send({
            from: 'Bamousso RH <information@bamousso.com>',
            to: adminEmail,
            subject: `⚠️ Rappel : Votre abonnement Bamousso expire dans ${daysLeft} jours`,
            html: `
              <div style="font-family: sans-serif; padding: 20px; border: 1px solid #fecaca; border-radius: 16px;">
                <h2 style="color: #dc2626;">Attention : Expiration proche</h2>
                <p>Bonjour,</p>
                <p>Votre abonnement Bamousso pour l'entreprise <strong>${company.name}</strong> arrive à son terme dans <strong>${daysLeft} jours</strong>.</p>
                <p>Pour éviter toute interruption de service, veuillez renouveler votre abonnement dès que possible.</p>
                <div style="margin: 20px 0;">
                  <a href="${frontendUrl()}/register" style="background-color: #ff5722; color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: bold;">Renouveler maintenant</a>
                </div>
                <p style="font-size: 12px; color: #666;">Si vous avez déjà effectué le règlement, ignorez cet email.</p>
              </div>
            `
          }).catch(error => logger.error("Rappel d'expiration non envoyé", error, "Cron"));
        }
      }
    }

    // 2. Suspendre les entreprises dont la date est dépassée
    const expiredCompanies = await prisma.company.updateMany({
      where: {
        subscriptionStatus: "ACTIVE",
        subscriptionEndsAt: { lte: now }
      },
      data: {
        subscriptionStatus: "SUSPENDED",
        isActive: false,
        isLocked: true,
        lockedAt: now
      }
    });

    res.json({ 
      success: true, 
      processed: expiringCompanies.length,
      suspended: expiredCompanies.count 
    });

  } catch (error) {
    console.error("Cron Error:", error);
    res.status(500).json({ error: "Internal Server Error" });
  }
};

/**
 * Nettoie les entreprises abandonnées (pas de paiement après 24h).
 */
export const cleanupAbandonedCompanies = async (req: Request, res: Response) => {
  if (!isCronAuthorized(req)) {
    return res.status(401).json({ message: "Non autorisé" });
  }

  try {
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

    // Trouver les entreprises fantômes
    const ghostCompanies = await prisma.company.findMany({
      where: {
        isActive: false,
        subscriptionStatus: "PAST_DUE",
        subscriptionEndsAt: null,
        createdAt: { lte: twentyFourHoursAgo }
      },
      select: { id: true }
    });

    if (ghostCompanies.length === 0) {
      return res.json({ success: true, message: "Aucune entreprise abandonnée à nettoyer." });
    }

    const ids = ghostCompanies.map(c => c.id);

    // Suppression en cascade (utilisateurs, puis entreprise)
    await prisma.$transaction([
      prisma.user.deleteMany({ where: { companyId: { in: ids } } }),
      prisma.company.deleteMany({ where: { id: { in: ids } } })
    ]);

    res.json({ 
      success: true, 
      cleaned: ids.length 
    });

  } catch (error) {
    console.error("Cleanup Cron Error:", error);
    res.status(500).json({ error: "Internal Server Error" });
  }
};

/**
 * Marque absents les salariés qui n'ont pas pointé à la fin de leur horaire.
 * Appelé chaque soir par Vercel Cron.
 */
export const markAbsences = async (req: Request, res: Response) => {
  if (!isCronAuthorized(req)) {
    return res.status(401).json({ message: "Non autorisé" });
  }
  try {
    const created = await markMissingAbsences();
    res.json({ created });
  } catch (error: any) {
    logger.error("Cron absences : échec", error?.message);
    res.status(500).json({ message: "Erreur lors du marquage des absences" });
  }
};
