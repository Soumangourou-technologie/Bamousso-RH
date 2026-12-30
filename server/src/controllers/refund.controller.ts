import type { Payment } from '@prisma/client';
import prisma from '../utils/prisma.js';
import { guaranteeDays } from '../shared/refunds.js';

export function eligibility(payment: Payment | null, now = new Date()) {
  if (!payment) return { eligible: false, message: 'Aucun abonnement payé pour cette entreprise.' };
  if (payment.status === 'REFUNDED') return { eligible: false, message: 'Premier abonnement déjà remboursé.' };
  if (!payment.paidAt || payment.kind !== 'SUBSCRIPTION' || payment.billingCycle !== 'MONTHLY' ||
      payment.currency !== 'XOF' || !payment.externalId || payment.status !== 'SUCCESS') {
    return { eligible: false, message: 'La garantie en ligne concerne le premier abonnement mensuel confirmé. Pour un paiement ancien ou différent, contactez le support.' };
  }
  const deadline = new Date(payment.paidAt.getTime() + guaranteeDays * 86400000);
  return now < deadline ? { eligible: true, deadline }
    : { eligible: false, deadline, message: 'Le délai de la garantie commerciale est écoulé.' };
}

export function firstPurchase(companyId: string) {
  return prisma.payment.findFirst({
    where: { companyId, status: { in: ['SUCCESS','REFUNDED'] },
      OR: [{ kind: 'SUBSCRIPTION' }, { kind: null }] },
    // Une ancienne transaction sans métadonnées ne doit pas offrir une deuxième garantie.
    orderBy: [{ paidAt: { sort: 'asc', nulls: 'first' } }, { createdAt: 'asc' }, { id: 'asc' }],
    include: { refund: true },
  });
}

// Called only after fetching the merchant transaction directly from GeniusPay.
export async function recordProviderRefund(externalId: string, amount: number, currency: string) {
  if (currency !== 'XOF' || !externalId || !Number.isFinite(amount) || amount <= 0) return false;
  return prisma.$transaction(async tx => {
    const payment = await tx.payment.findFirst({
      where: { externalId, amount, currency, kind: 'SUBSCRIPTION' }, include: { refund: true },
    });
    if (!payment?.refund) return false;
    if (payment.status === 'REFUNDED') return payment.refund.status === 'REFUNDED';
    if (payment.status !== 'SUCCESS' || payment.refund.status !== 'APPROVED' || !payment.paidAt) return false;
    const changed = await tx.payment.updateMany({
      where: { id: payment.id, status: 'SUCCESS' }, data: { status: 'REFUNDED' },
    });
    if (!changed.count) return false;
    await tx.refundRequest.update({ where: { id: payment.refund.id },
      data: { status: 'REFUNDED', refundedAt: new Date() } });
    // A later paid period must remain active.
    const newer = await tx.payment.findFirst({ where: { companyId: payment.companyId,
      status: 'SUCCESS', kind: 'SUBSCRIPTION', paidAt: { gte: payment.paidAt } } });
    if (!newer) {
      await tx.company.updateMany({ where: { id: payment.companyId, subscriptionStatus: 'ACTIVE',
        subscriptionEndsAt: new Date(payment.paidAt.getTime() + 30 * 86400000) },
        data: { subscriptionStatus: 'DISCOVERY', subscriptionEndsAt: null, trialEndsAt: null, extraEmployees: 0 } });
    }
    return true;
  }, { isolationLevel: 'Serializable' });
}
