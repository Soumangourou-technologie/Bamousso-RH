import { Request, Response } from 'express';
import axios from 'axios';
import crypto from 'node:crypto';
import type { AuthRequest } from '../middleware/auth.js';
import { recordProviderRefund } from './refund.controller.js';
import { openRegistrationHash } from '../utils/registrationPassword.js';
import prisma from '../utils/prisma.js';
import { logger } from '../utils/logger.js';
import { sendSubscriptionConfirmation, sendAdminSubscriptionNotification, sendRegistrationWelcomeEmail } from '../utils/mailer.js';
import { generateSubscriptionPDF } from '../utils/pdfGenerator.js';
import { calculateTotalAmount, PlanType, BillingCycle } from '../shared/pricing.js';
import { DEFAULT_FRONTEND_URL, frontendUrl } from '../utils/frontendUrl.js';

// L'ancienne adresse pay.genius.ci est fermée (« Site en maintenance », 404), constaté le 29/12/2026.
// Surchargeable par GENIUSPAY_API_URL si le prestataire change encore d'adresse.
const geniusPayApi = () =>
  (process.env.GENIUSPAY_API_URL?.trim() || 'https://geniuspay.ci/api/v1/merchant').replace(/\/+$/, '');

/**
 * Traite un paiement réussi (crée l'entreprise & l'utilisateur pour une nouvelle inscription, 
 * ou active l'abonnement pour une entreprise existante)
 */
export const processSuccessfulPayment = async (transactionId: string, amount: number | string, metadata: any) => {
  const numericAmount = Number(amount);
  if (!transactionId || !Number.isFinite(numericAmount) || numericAmount <= 0) return { success: false };
  const isNewRegistration = metadata.isNewRegistration === true || metadata.isNewRegistration === 'true' || Boolean(metadata.companyName && metadata.email);

  if (isNewRegistration) {
    const email = metadata.email;
    const companyName = metadata.companyName;
    const firstName = metadata.firstName || 'Client';
    const lastName = metadata.lastName || '';
    const phone = metadata.phone || '';
    const plan = (metadata.plan || 'FITINI').toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const billingCycle = metadata.billingCycle || 'MONTHLY';
    const extraEmployees = Number(metadata.extraEmployees) || 0;

    const paid = await prisma.payment.findFirst({ where: { externalId: transactionId, status: "SUCCESS" }, select: { id: true } });
    if (paid) return { success: true };

    if (numericAmount !== calculateTotalAmount(plan as PlanType, billingCycle, extraEmployees)) return { success: false };

    const existingUser = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existingUser) return { success: false };

    // Compatibilité avec les paiements déjà initialisés avant la correction.
    const password = typeof metadata.passwordEnvelope === 'string'
      ? openRegistrationHash(metadata.passwordEnvelope, email)
      : metadata.hashedPassword;
    if (typeof password !== 'string' || !/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(password)) {
      throw new Error('Identifiants d’inscription incomplets');
    }
    // 1. CRÉATION DE L'ENTREPRISE ET DE L'UTILISATEUR EN BASE DE DONNÉES UNIQUEMENT APRÈS PAIEMENT RÉEL VALIDÉ
    await prisma.$transaction(async (tx) => {
      const newCompany = await tx.company.create({
        data: {
          name: companyName,
          isActive: true,
          subscriptionStatus: "ACTIVE",
          subscriptionEndsAt: new Date(Date.now() + (billingCycle === 'YEARLY' ? 365 : 30) * 24 * 60 * 60 * 1000),
          trialEndsAt: null,
          plan: plan,
          billingCycle: billingCycle,
          extraEmployees: extraEmployees,
          isLocked: false,
          lockedAt: null,
        } as any,
      });

      const newUser = await tx.user.create({
        data: {
          email,
          phone,
          password,
          firstName,
          lastName,
          role: "COMPANY_ADMIN",
          companyId: newCompany.id,
          status: "ACTIVE",
        },
      });

      await tx.company.update({
        where: { id: newCompany.id },
        data: { managerId: newUser.id }
      });

      await tx.payment.create({
        data: {
          amount: numericAmount,
          reference: `BAM-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          externalId: transactionId.toString(),
          status: "SUCCESS", paidAt: new Date(), kind: "SUBSCRIPTION", billingCycle,
          companyId: newCompany.id,
          description: `Abonnement Bamousso RH - Formule ${plan}`,
        }
      });

    });

    // 2. Envoyer le lien de connexion une fois le compte créé.
    try {
      await sendRegistrationWelcomeEmail(email, firstName, companyName, plan);
    } catch (mailErr) {
      await logger.error("Erreur envoi email bienvenue après paiement", mailErr, "PaymentController");
    }


    // 3. ENVOI DE LA CONFIRMATION ET FACTURE PDF
    try {
      const pdfBuffer = await generateSubscriptionPDF({
        companyName: companyName,
        plan: plan,
        amount: numericAmount,
        date: new Date().toLocaleDateString(),
        transactionId: transactionId,
        billingCycle: billingCycle
      });
      await sendSubscriptionConfirmation(email, companyName, plan, numericAmount, pdfBuffer);
      await sendAdminSubscriptionNotification(companyName, plan, numericAmount, pdfBuffer);
    } catch (pdfErr) {
      await logger.error("Erreur envoi facture après paiement", pdfErr, "PaymentController");
    }

    return { success: true };
  } else {
    // Cas Entreprise existante (Renouvellement)
    const companyId = metadata.companyId;
    if (!companyId) return { success: false, message: "Company ID manquant" };

    const extraEmployees = Number(metadata.extraEmployees) || 0;
    const isAddOn = metadata.isAddOn === 'true' || metadata.isAddOn === true;
    const plan = (metadata.plan || 'FITINI').toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const billingCycle = metadata.billingCycle || 'MONTHLY';

    if (!['FITINI','LOUBA','KORO'].includes(plan) || !['MONTHLY','YEARLY'].includes(billingCycle)
        || !Number.isSafeInteger(extraEmployees) || extraEmployees < 0) return { success: false };
    const expected = calculateTotalAmount(plan, billingCycle, extraEmployees)
      - (isAddOn ? calculateTotalAmount(plan, billingCycle, 0) : 0);
    if (expected !== numericAmount) return { success: false };
    const now = new Date();
    const updateData = isAddOn ? { extraEmployees: { increment: extraEmployees } } : {
      subscriptionStatus: "ACTIVE", isActive: true, isLocked: false, lockedAt: null,
      trialEndsAt: null, plan, billingCycle, extraEmployees,
      subscriptionEndsAt: new Date(now.getTime() + (billingCycle === 'YEARLY' ? 365 : 30) * 86400000),
    };

    const company = await prisma.$transaction(async tx => {
      const updated = await tx.payment.updateMany({
        where: { externalId: transactionId, companyId, amount: numericAmount, status: "PENDING" },
        data: { status: "SUCCESS", paidAt: now, billingCycle, kind: isAddOn ? "ADD_ON" : "SUBSCRIPTION" },
      });
      if (!updated.count) return null;
      return tx.company.update({
        where: { id: companyId },
        data: updateData,
        include: { users: { where: { role: 'COMPANY_ADMIN' }, take: 1 } },
      });
    });
    if (!company) {
      const paid = await prisma.payment.findFirst({ where: { externalId: transactionId, companyId, amount: numericAmount, status: "SUCCESS" }, select: { id: true } });
      return { success: Boolean(paid) };
    }

    try {
      const adminEmail = company.users[0]?.email;
      const pdfBuffer = await generateSubscriptionPDF({
        companyName: company.name,
        plan: plan,
        amount: numericAmount,
        date: new Date().toLocaleDateString(),
        transactionId: transactionId,
        billingCycle: billingCycle
      });

      if (adminEmail) {
        await sendSubscriptionConfirmation(adminEmail, company.name, plan, numericAmount, pdfBuffer);
      }
      await sendAdminSubscriptionNotification(company.name, plan, numericAmount, pdfBuffer);
    } catch (mailError) {
      await logger.error("Erreur envoi emails confirmation", mailError, "PaymentController");
    }

    return { success: true };
  }
};

/**
 * Initialise un paiement avec GeniusPay
 */
export const initiatePayment = async (req: AuthRequest, res: Response) => {
  try {
    const companyId = req.user?.companyId;
    if (!companyId || companyId !== req.body.companyId || req.body.pendingToken) {
      return res.status(403).json({ message: "Connectez-vous à votre espace entreprise pour payer." });
    }
    const normalizedPlan = req.body.plan as PlanType;
    const billingCycle: BillingCycle = req.body.billingCycle ?? 'MONTHLY';
    const isAddOn = req.body.isAddOn === true;
    const extraEmployees = Number(req.body.extraEmployees ?? 0);
    if (!['FITINI', 'LOUBA', 'KORO'].includes(normalizedPlan) || !['MONTHLY','YEARLY'].includes(billingCycle)
        || !Number.isSafeInteger(extraEmployees) || extraEmployees < 0 || extraEmployees > 1000000
        || (normalizedPlan === 'KORO' && (extraEmployees || isAddOn))) {
      return res.status(400).json({ message: "Vérifiez votre formule et votre effectif." });
    }
    if (isAddOn) {
      const active = await prisma.company.findFirst({ where: {
        id: companyId, isActive: true, isLocked: false, subscriptionStatus: "ACTIVE",
        plan: normalizedPlan, billingCycle,
        OR: [{ subscriptionEndsAt: null }, { subscriptionEndsAt: { gt: new Date() } }],
      } });
      if (!active) return res.status(403).json({ message: "Abonnement actif requis pour ajouter des places." });
    }
    const description = (isAddOn ? "Places supplémentaires" : "Abonnement") + " Bamousso · " + normalizedPlan;
    // Calcul sécurisé du montant côté serveur
    let calculatedAmount = 0;
    if (isAddOn) {
      calculatedAmount = calculateTotalAmount('FITINI', billingCycle, extraEmployees) - calculateTotalAmount('FITINI', billingCycle, 0);
    } else {
      calculatedAmount = calculateTotalAmount(normalizedPlan, billingCycle, extraEmployees);
    }

    if (calculatedAmount <= 0) {
      return res.status(400).json({ success: false, message: "Montant invalide ou formule gratuite (aucune transaction requise)." });
    }

    const apiKey = process.env.GENIUSPAY_KEY;
    const apiSecret = process.env.GENIUSPAY_SECRET;

    if (!apiKey || !apiSecret) {
      const errorMsg = "Clés GeniusPay manquantes dans .env";
      await logger.error(errorMsg, undefined, "PaymentController");
      return res.status(500).json({ success: false, message: errorMsg });
    }

    // Le prestataire de paiement refuse localhost : en local, on renvoie vers le site officiel.
    const cleanFrontendUrl = frontendUrl().replace(/^http:\/\/localhost:\d+$/, DEFAULT_FRONTEND_URL);

    const metadata = { companyId, isNewRegistration: false, plan: normalizedPlan, billingCycle, extraEmployees, isAddOn };
    const response = await axios.post(`${geniusPayApi()}/payments`, {
      amount: calculatedAmount,
      description,
      currency: "XOF",
      metadata: metadata,
      success_url: `${cleanFrontendUrl}/payment-success?companyId=${encodeURIComponent(companyId)}`,
      error_url: `${cleanFrontendUrl}/payment-cancelled`,
    }, {
      headers: {
        'X-API-Key': apiKey,
        'X-API-Secret': apiSecret,
        'X-PUBLIC-KEY': apiKey,
        'X-SECRET-KEY': apiSecret,
        'Authorization': `Bearer ${apiSecret}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'Idempotency-Key': crypto.randomUUID()
      },
      timeout: 15000,
    });

    if (response.data && response.data.data && response.data.data.checkout_url) {
      const transactionId = response.data.data.transaction_id || response.data.data.id || response.data.data.reference;

      if (!transactionId) throw new Error("Référence de transaction manquante");
      await prisma.payment.create({
        data: {
          amount: calculatedAmount, reference: `BAM-${crypto.randomUUID()}`,
          externalId: String(transactionId), providerRef: String(response.data.data.reference || transactionId),
          billingCycle, kind: isAddOn ? "ADD_ON" : "SUBSCRIPTION",
          status: "PENDING", companyId, description,
        }
      });

      return res.json({
        success: true,
        url: response.data.data.checkout_url,
        transactionId: transactionId,
        paymentReference: response.data.data.reference || transactionId
      });
    }

    throw new Error(response.data.message || "Réponse invalide de GeniusPay");

  } catch (error: any) {
    await logger.error("GeniusPay Initiation Error", {
      status: error.response?.status,
      code: error.response?.data?.error?.code || error.code, // ex. INVALID_API_KEY, ENOTFOUND
    }, "PaymentController");
    
    res.status(500).json({ 
      success: false, 
      message: "Erreur lors de l'initialisation du paiement."
    });
  }
};

// Les deux points d’entrée confirment la transaction auprès du prestataire.
export async function verifyMerchantPayment(reference: unknown, refundOnly = false) {
  if (typeof reference !== 'string' || !/^[a-zA-Z0-9_-]{1,120}$/.test(reference)) return { success: false };
  const apiKey = process.env.GENIUSPAY_KEY;
  const apiSecret = process.env.GENIUSPAY_SECRET;
  if (!apiKey || !apiSecret) return { success: false };
  const response = await axios.get(`${geniusPayApi()}/payments/${encodeURIComponent(reference)}`, {
    headers: { 'X-API-Key': apiKey, 'X-API-Secret': apiSecret },
    timeout: 10000,
  });
  const payment = response.data?.data;
  if (payment?.status === 'refunded') {
    const id = String(payment.transaction_id || payment.id || payment.reference || reference);
    const recorded = await recordProviderRefund(id, Number(payment.amount), payment.currency);
    return { success: false, refunded: recorded };
  }
  if (refundOnly || !payment || (payment.currency && payment.currency !== 'XOF') || !['completed', 'SUCCESS'].includes(payment.status)) return { success: false };
  const id = String(payment.transaction_id || payment.id || payment.reference || reference);
  return processSuccessfulPayment(id, payment.amount, payment.metadata || {});
}

export const handleWebhook = async (req: Request, res: Response) => {
  try {
    const { event, data } = req.body;
    if (event === 'payment.refunded' || data?.status === 'refunded' || event === 'payment.success' || ['completed', 'SUCCESS'].includes(data?.status)) {
      const reference = data?.reference || data?.transaction_id || data?.id;
      const result = await verifyMerchantPayment(reference == null ? undefined : String(reference));
      if (!result.success && !('refunded' in result && result.refunded)) return res.status(503).send('Paiement non confirmé');
    }
    res.status(200).send('OK');
  } catch {
    await logger.error("Vérification du webhook GeniusPay indisponible", undefined, "PaymentController");
    res.status(503).send('Webhook Error');
  }
};

export const confirmPayment = async (req: Request, res: Response) => {
  try {
    const result = await verifyMerchantPayment(req.params.token);
    return res.json(result.success
      ? { success: true, status: "SUCCESS" }
      : { success: false, message: "Paiement non confirmé ou en cours de validation." });
  } catch {
    return res.status(503).json({ success: false, message: "Vérification du paiement momentanément indisponible." });
  }
};
