import type { Request, Response, NextFunction } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import { Prisma } from "@prisma/client";
import prisma from "../utils/prisma.js";
import { z } from "zod";
import { catchAsync } from '../utils/catchAsync.js';
import { sendPasswordResetEmail } from '../utils/mailer.js';
import { uploadToStorage } from '../utils/supabase.js';
import { logger } from '../utils/logger.js';

import { planForEmployeeCount } from '../shared/pricing.js';

const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email("Format d'email invalide").max(254),
  password: z.string().min(8).refine(value => Buffer.byteLength(value, "utf8") <= 72),
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Format d'email invalide"),
  password: z.string().min(1, "Le mot de passe est requis").max(200),
});

const registerCompanySchema = registerSchema.extend({
  companyName: z.string().trim().min(2).max(150),
  phone: z.string().trim().min(8).max(30),
  employeeCount: z.number().int().min(1).max(1000000),
});

const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email("Format d'email invalide"),
});

const resetPasswordSchema = z.object({
  token: z.string().min(10, "Token invalide"),
  password: z.string().min(8, "Le mot de passe doit contenir au moins 8 caractères"),
});

/**
 * Recherche un compte par e-mail sans tenir compte des majuscules.
 * Les nouveaux comptes sont enregistrés en minuscules ; les anciens peuvent en contenir.
 */
async function findUserByEmail<T extends Prisma.UserInclude>(email: string, include?: T) {
  const exact = await prisma.user.findUnique({ where: { email }, include });
  if (exact) return exact;
  return prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } }, include });
}

const sessionCookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: process.env.NODE_ENV === 'production' ? 'none' as const : 'lax' as const,
});

/** Émet le jeton de session (valable 1 jour) et le dépose en cookie. */
function issueSession(
  res: Response,
  user: { id: string; role: string; companyId: string | null; tokenVersion: number; customRole?: { permissions: string[] } | null },
) {
  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) throw new Error("JWT_SECRET is not defined in environment variables");
  const token = jwt.sign(
    { id: user.id, role: user.role, companyId: user.companyId, permissions: user.customRole?.permissions || [], tv: user.tokenVersion },
    jwtSecret,
    { expiresIn: "1d" },
  );
  res.cookie('token', token, { ...sessionCookieOptions(), maxAge: 24 * 60 * 60 * 1000 });
}

export const register = catchAsync(async (req: Request, res: Response) => {
  const result = registerSchema.safeParse(req.body);
  if (!result.success) return res.status(400).json({ message: "Vérifiez le nom, l’adresse e-mail et le mot de passe (8 caractères minimum)." });
  const { email, password, firstName, lastName } = result.data;
  if (!process.env.JWT_SECRET) throw new Error("Session indisponible");
  if (await findUserByEmail(email)) {
    return res.status(409).json({ message: "Cet e-mail est déjà utilisé. Connectez-vous à votre compte existant." });
  }
  try {
    const user = await prisma.user.create({
      data: { email, firstName, lastName, password: await bcrypt.hash(password, 10), role: "PERSONAL" },
      select: { id: true, email: true, role: true, firstName: true, lastName: true, status: true, companyId: true, tokenVersion: true },
    });
    issueSession(res, user);
    const { tokenVersion, ...profile } = user;
    res.status(201).json({ message: "Compte personnel créé.", user: { ...profile, permissions: [] }, company: null });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return res.status(409).json({ message: "Cet e-mail est déjà utilisé. Connectez-vous à votre compte existant." });
    }
    throw error;
  }
});

export const registerCompany = catchAsync(async (req: Request, res: Response) => {
  try {
    const result = registerCompanySchema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({ 
        message: "Données invalides", 
        errors: result.error.issues.map(e => e.message) 
      });
    }

    const { companyName, email, phone, password, firstName, lastName, employeeCount } = result.data;

    // Vérifier si l'utilisateur existe déjà
    const existingUser = await findUserByEmail(email);
    if (existingUser) {
      return res.status(400).json({ message: "Cet email est déjà utilisé par un autre utilisateur" });
    }

    // Vérifier si l'entreprise existe déjà
    const existingCompany = await prisma.company.findFirst({ where: { name: companyName } });
    if (existingCompany) {
      return res.status(400).json({ message: "Ce nom d'entreprise est déjà utilisé" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      throw new Error("JWT_SECRET is not defined in environment variables");
    }

    const { user, company } = await prisma.$transaction(async tx => {
      const company = await tx.company.create({
        data: {
          name: companyName, plan: planForEmployeeCount(employeeCount),
          isActive: true, isLocked: false, subscriptionStatus: "DISCOVERY",
          trialEndsAt: null, subscriptionEndsAt: null,
        },
        select: { id: true, name: true, plan: true, subscriptionStatus: true, isActive: true,
          isLocked: true, billingCycle: true, extraEmployees: true },
      });
      const user = await tx.user.create({
        data: { email, phone, firstName, lastName, password: hashedPassword,
          companyId: company.id, role: "COMPANY_ADMIN", status: "ACTIVE" },
        select: { id: true, email: true, firstName: true, lastName: true,
          companyId: true, role: true, status: true, tokenVersion: true },
      });
      await tx.company.update({ where: { id: company.id }, data: { managerId: user.id } });
      return { company, user };
    });
    issueSession(res, user);
    const { tokenVersion, ...profile } = user;
    return res.status(201).json({ success: true, user: { ...profile, permissions: [] }, company });
  } catch (error: any) {
    console.error("ERREUR CRITIQUE [registerCompany]:", error);
    
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') {
        return res.status(400).json({ message: "Le nom de l'entreprise ou l'email est déjà utilisé" });
      }
    }

    // On ne renvoie plus d'informations sensibles (stack trace) même en dev
    return res.status(500).json({ 
      message: "Erreur lors de la création du compte",
    });
  }
});

export const forgotPassword = catchAsync(async (req: Request, res: Response) => {
  const { email } = forgotPasswordSchema.parse(req.body);
  const user = await findUserByEmail(email);
  if (!user) {
    return res.json({ message: "Si le compte existe, un email de réinitialisation a été envoyé." });
  }
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordResetToken: tokenHash, passwordResetExpiresAt: expiresAt },
  });

  // Envoi automatique de l'e-mail via Resend. Un échec est journalisé par le mailer,
  // mais la réponse reste identique pour ne pas révéler si le compte existe.
  await sendPasswordResetEmail(user.email, `${user.firstName} ${user.lastName}`, rawToken).catch(() => undefined);

  return res.json({
    message: "Si le compte existe, un email de réinitialisation a été envoyé."
  });
});

export const resetPassword = catchAsync(async (req: Request, res: Response) => {
  const { token, password } = resetPasswordSchema.parse(req.body);
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  const user = await prisma.user.findFirst({
    where: {
      passwordResetToken: tokenHash,
      passwordResetExpiresAt: { gt: new Date() },
    },
  });
  if (!user) {
    return res.status(400).json({ message: "Token invalide ou expiré." });
  }
  const hashedPassword = await bcrypt.hash(password, 10);
  await prisma.user.update({
    where: { id: user.id },
    data: {
      password: hashedPassword,
      passwordResetToken: null,
      passwordResetExpiresAt: null,
      tokenVersion: { increment: 1 }, // ferme les sessions ouvertes avec l'ancien mot de passe
    },
  });
  res.json({ message: "Mot de passe mis à jour avec succès." });
});

// Empreinte bcrypt factice : la comparaison prend le même temps quand l'e-mail est inconnu
const DUMMY_HASH = bcrypt.hashSync("compte-inexistant", 10);

export const login = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: "Identifiants invalides" });
  }
  const { email, password } = parsed.data;
  const user = await findUserByEmail(email, { company: true, customRole: true });
  // Même réponse (et même coût bcrypt) que le compte existe ou non : pas de fuite d'information
  const isMatch = await bcrypt.compare(password, user?.password ?? DUMMY_HASH);
  if (!user || !isMatch) {
    return res.status(400).json({ message: "Identifiants invalides" });
  }
  // Ces messages ne s'affichent qu'après vérification du mot de passe
  if (user.status === "INACTIVE") {
    return res.status(403).json({ message: "Ce compte a été désactivé. Contactez votre administrateur." });
  }
  if (user.company && !user.company.isActive && user.role !== 'SUPER_ADMIN'
      && !(user.role === 'COMPANY_ADMIN' && user.company.subscriptionStatus === 'SUSPENDED' && user.company.isLocked)) {
    return res.status(403).json({ 
      message: "Compte en attente d'activation. Veuillez finaliser votre paiement." 
    });
  }
  // Un employé invité devient actif dès sa première connexion réussie.
  await prisma.user.update({
    where: { id: user.id },
    data: { isOnline: true, ...(user.status === "INVITED" ? { status: "ACTIVE" } : {}) }
  });
  issueSession(res, user);

  const responseData = { 
    user: { 
      id: user.id, 
      email: user.email, 
      role: user.role, 
      firstName: user.firstName, 
      lastName: user.lastName, 
      avatarUrl: user.avatarUrl ?? null,
      companyId: user.companyId,
      status: user.status === "INVITED" ? "ACTIVE" : (user as any).status,
      permissions: user.customRole?.permissions || [],
      currentLat: user.currentLat,
      currentLng: user.currentLng,
      lastLocationUpdate: user.lastLocationUpdate,
    },
    company: user.company ? {
      id: user.company.id,
      name: user.company.name,
      logoUrl: user.company.logoUrl,
      plan: (user.company as any).plan,
      billingCycle: (user.company as any).billingCycle,
      isLocked: (user.company as any).isLocked,
      isActive: user.company.isActive,
      trialEndsAt: (user.company as any).trialEndsAt,
      subscriptionEndsAt: (user.company as any).subscriptionEndsAt,
      subscriptionStatus: (user.company as any).subscriptionStatus,
      extraEmployees: (user.company as any).extraEmployees,
    } : null,
  };
  return res.json(responseData);
});

export const getCurrentUser = catchAsync(async (req: any, res: Response) => {
  const userId = req.user?.id;
  if (!userId) {
    return res.status(401).json({ success: false, message: "Non authentifié" });
  }
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { company: true, customRole: true },
  });
  if (!user) {
    return res.status(404).json({ success: false, message: "Utilisateur introuvable" });
  }

  // Rafraîchit le jeton avec le rôle et les permissions à jour
  issueSession(res, user);

  res.json({
    success: true,
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
      firstName: user.firstName,
      lastName: user.lastName,
      avatarUrl: user.avatarUrl ?? null,
      companyId: user.companyId,
      permissions: user.customRole?.permissions || [],
      currentLat: user.currentLat,
      currentLng: user.currentLng,
      lastLocationUpdate: user.lastLocationUpdate,
    },
    company: user.company ? {
      id: user.company.id,
      name: user.company.name,
      logoUrl: user.company.logoUrl,
      plan: (user.company as any).plan,
      billingCycle: (user.company as any).billingCycle,
      isActive: user.company.isActive,
      isLocked: (user.company as any).isLocked,
      trialEndsAt: (user.company as any).trialEndsAt,
      subscriptionEndsAt: (user.company as any).subscriptionEndsAt,
      subscriptionStatus: (user.company as any).subscriptionStatus,
      extraEmployees: (user.company as any).extraEmployees,
    } : null
  });
});

export const logout = catchAsync(async (req: any, res: Response) => {
  res.clearCookie('token', sessionCookieOptions());
  
  if (req.user?.id) {
    // Invalide le jeton côté serveur (il ne pourra plus être réutilisé, même copié)
    await prisma.user.update({
      where: { id: req.user.id },
      data: { isOnline: false, tokenVersion: { increment: 1 } }
    }).catch(() => {});
  }
  
  res.json({ success: true, message: "Déconnecté avec succès" });
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8, "Le nouveau mot de passe doit contenir au moins 8 caractères.").max(128),
});

/**
 * Changement de son propre mot de passe (tout compte connecté, employé compris).
 * Exige l'ancien mot de passe ; les autres sessions sont fermées et celle-ci est renouvelée.
 */
export const changeOwnPassword = catchAsync(async (req: Request, res: Response) => {
  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: parsed.error.issues[0]?.message ?? "Données invalides." });
  }
  const userId = (req as any).user?.id as string | undefined;
  if (!userId) return res.status(401).json({ message: "Session expirée. Reconnectez-vous." });

  const user = await prisma.user.findUnique({ where: { id: userId }, include: { customRole: true } });
  if (!user) return res.status(401).json({ message: "Session expirée. Reconnectez-vous." });

  const { currentPassword, newPassword } = parsed.data;
  if (!(await bcrypt.compare(currentPassword, user.password))) {
    return res.status(400).json({ message: "Le mot de passe actuel est incorrect." });
  }
  if (await bcrypt.compare(newPassword, user.password)) {
    return res.status(400).json({ message: "Choisissez un mot de passe différent de l'actuel." });
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      password: await bcrypt.hash(newPassword, 10),
      tokenVersion: { increment: 1 },
      passwordResetToken: null,
      passwordResetExpiresAt: null,
    },
    include: { customRole: true },
  });
  issueSession(res, updated);
  res.json({ message: "Mot de passe modifié. Vos autres appareils ont été déconnectés." });
});

const AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp"];
const AVATAR_MAX_BYTES = 3 * 1024 * 1024;

/** Photo de profil : chaque personne connectée choisit (ou retire) la sienne. */
export const updateOwnAvatar = catchAsync(async (req: Request, res: Response) => {
  const userId = (req as any).user?.id as string | undefined;
  if (!userId) return res.status(401).json({ message: "Session expirée. Reconnectez-vous." });
  const file = (req as any).file as { mimetype: string; size: number } | undefined;
  if (!file) return res.status(400).json({ message: "Choisissez une image." });
  if (!AVATAR_TYPES.includes(file.mimetype)) {
    return res.status(400).json({ message: "Format accepté : JPEG, PNG ou WebP." });
  }
  if (file.size > AVATAR_MAX_BYTES) {
    return res.status(400).json({ message: "Image trop lourde (3 Mo maximum)." });
  }
  const { url: avatarUrl, reason } = await uploadToStorage(file as any);
  if (!avatarUrl) {
    logger.error("Photo de profil : envoi vers le stockage refusé", { reason, userId });
    return res.status(502).json({ message: `L'envoi de la photo a échoué${reason ? ` (${reason})` : ''}. Réessayez.` });
  }
  const user = await prisma.user.update({ where: { id: userId }, data: { avatarUrl }, select: { avatarUrl: true } });
  res.json({ message: "Photo mise à jour.", avatarUrl: user.avatarUrl });
});

export const removeOwnAvatar = catchAsync(async (req: Request, res: Response) => {
  const userId = (req as any).user?.id as string | undefined;
  if (!userId) return res.status(401).json({ message: "Session expirée. Reconnectez-vous." });
  await prisma.user.update({ where: { id: userId }, data: { avatarUrl: null } });
  res.json({ message: "Photo retirée.", avatarUrl: null });
});
