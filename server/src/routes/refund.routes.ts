import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import prisma from '../utils/prisma.js';
import { authenticateBilling, authorize, type AuthRequest } from '../middleware/auth.js';
import { eligibility, firstPurchase } from '../controllers/refund.controller.js';
import { verifyMerchantPayment } from '../controllers/payment.controller.js';
import { reasons } from '../shared/refunds.js';

const router = Router();
const owner = authorize(['COMPANY_ADMIN']);
const admin = authorize(['SUPER_ADMIN']);
const form = z.object({ paymentId: z.string().min(1).max(100), reason: z.enum(reasons),
  comment: z.string().trim().max(1000).optional() }).strict();
const decision = z.object({ status: z.enum(['APPROVED', 'REJECTED']), response: z.string().trim().min(3).max(500) }).strict();

router.use(authenticateBilling, (_req,res,next) => { res.set('Cache-Control','no-store'); next(); });

router.get('/', owner, async (req: AuthRequest, res) => {
  const payment = await firstPurchase(req.user!.companyId!);
  const request = payment?.refund;
  res.json({ ...eligibility(payment),
    payment: payment && { id: payment.id, reference: payment.reference, amount: payment.amount,
      currency: payment.currency, paidAt: payment.paidAt, billingCycle: payment.billingCycle },
    request: request && { status: request.status, reason: request.reason, comment: request.comment,
      createdAt: request.createdAt, response: request.response, refundedAt: request.refundedAt },
  });
});

router.post('/', owner, async (req: AuthRequest, res) => {
  const input = form.safeParse(req.body);
  if (!input.success) return res.status(400).json({ message: 'Vérifiez le motif et le commentaire.' });
  const payment = await firstPurchase(req.user!.companyId!);
  if (!payment || payment.id !== input.data.paymentId) return res.status(404).json({ message: 'Paiement introuvable.' });
  const policy = eligibility(payment);
  if (!policy.eligible) return res.status(422).json({ message: policy.message });
  try {
    await prisma.refundRequest.create({ data: { ...input.data, requestedBy: req.user!.id } });
    res.sendStatus(201);
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return res.status(409).json({ message: 'Cette demande est déjà enregistrée.' });
    }
    throw err;
  }
});

router.get('/admin', admin, async (req, res) => {
  const page = z.coerce.number().int().min(1).max(100000).safeParse(req.query.page ?? 1);
  if (!page.success) return res.sendStatus(400);
  const rows = await prisma.refundRequest.findMany({
    include: { payment: { select: { reference: true, amount: true, currency: true,
      providerRef: true, externalId: true, paidAt: true, company: { select: { name: true } } } } },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page.data-1)*20, take: 21,
  });
  res.json({ items: rows.slice(0,20), more: rows.length > 20 });
});

router.patch('/admin/:id', admin, async (req: AuthRequest, res) => {
  const input = decision.safeParse(req.body);
  if (!input.success) return res.status(400).json({ message: 'Indiquez une décision et une réponse au client.' });
  const updated = await prisma.refundRequest.updateMany({
    where: { id: String(req.params.id), status: 'REQUESTED' },
    data: { ...input.data, reviewedBy: req.user!.id, reviewedAt: new Date() },
  });
  if (!updated.count) return res.status(409).json({ message: 'Demande déjà traitée ou introuvable.' });
  res.sendStatus(204);
});

router.post('/admin/:id/verify', admin, async (req, res) => {
  const row = await prisma.refundRequest.findUnique({ where: { id: String(req.params.id) }, include: { payment: true } });
  if (row?.status !== 'APPROVED') return res.status(409).json({ message: 'Aucune vérification en attente.' });
  try {
    await verifyMerchantPayment(row.payment.providerRef || row.payment.externalId, true);
    const checked = await prisma.refundRequest.findUnique({ where: { id: row.id } });
    if (checked?.status === 'REFUNDED') return res.sendStatus(204);
    res.status(409).json({ message: 'Remboursement intégral non confirmé par GeniusPay. Vérifiez la transaction.' });
  } catch {
    res.status(503).json({ message: 'Vérification momentanément indisponible.' });
  }
});

export default router;
