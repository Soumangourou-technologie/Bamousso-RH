import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { authenticate, type AuthRequest } from '../middleware/auth.js';
import prisma from '../utils/prisma.js';
import { buildFneRequest, fneSubmission, getFneConfig, sendFneRequest } from '../utils/fne.js';

const router = Router();
const certificateFields = {
  status: true,
  reference: true,
  verificationUrl: true,
  stickerBalance: true,
  issuedAt: true,
  updatedAt: true,
} satisfies Prisma.FneCertificationSelect;

router.use(authenticate, (req: AuthRequest, res, next) => {
  if (!req.user?.companyId || !['COMPANY_ADMIN', 'COMPTABLE'].includes(req.user.role)) {
    res.status(403).json({ message: 'Accès réservé aux administrateurs et comptables de l’entreprise.' });
    return;
  }
  res.setHeader('Cache-Control', 'private, no-store');
  next();
});

router.get('/', async (req: AuthRequest, res) => {
  const page = z.coerce.number().int().min(1).max(1000000).default(1).safeParse(req.query.page);
  if (!page.success) return res.status(400).json({ message: 'Numéro de page invalide.' });
  const companyId = req.user!.companyId!;
  const config = getFneConfig(companyId);
  const pageSize = 25;
  const sales = await prisma.saleInvoice.findMany({
    where: { companyId, OR: [{ status: 'PAID' }, { fneCertification: { isNot: null } }] },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    skip: (page.data - 1) * pageSize,
    take: pageSize + 1,
    select: {
      id: true, invoiceNumber: true, createdAt: true, clientName: true, totalTTC: true, status: true,
      fneCertification: { select: certificateFields },
    },
  });
  res.json({
    sales: sales.slice(0, pageSize),
    hasMore: sales.length > pageSize,
    connection: config && { establishment: config.establishment, pointOfSale: config.pointOfSale },
  });
});

router.get('/:id', async (req: AuthRequest, res) => {
  const id = z.uuid().safeParse(req.params.id);
  if (!id.success) return res.status(404).json({ message: 'Vente introuvable.' });
  const sale = await prisma.saleInvoice.findFirst({
    where: { id: id.data, companyId: req.user!.companyId, status: 'PAID' },
    select: {
      id: true, invoiceNumber: true, clientName: true, clientPhone: true, paymentMethod: true,
      totalHT: true, totalVAT: true, totalTTC: true,
      items: {
        orderBy: { id: 'asc' },
        select: { id: true, quantity: true, unitPrice: true, vatRate: true, product: { select: { name: true } } },
      },
    },
  });
  if (!sale) return res.status(404).json({ message: 'Vente introuvable.' });
  res.json(sale);
});

router.post('/:id/issue', async (req: AuthRequest, res) => {
  const id = z.uuid().safeParse(req.params.id);
  const input = fneSubmission.safeParse(req.body);
  if (!id.success || !input.success) {
    return res.status(400).json({ message: 'Vérifiez les coordonnées du client, le NCC, les articles et la confirmation.' });
  }

  const { companyId, id: submittedById } = req.user!;
  const config = getFneConfig(companyId!);
  if (!config) return res.status(503).json({ message: 'Le raccordement FNE est en attente d’activation.' });

  const saleInvoiceId = id.data;
  const sale = await prisma.saleInvoice.findFirst({
    where: { id: saleInvoiceId, companyId },
    include: { items: { orderBy: { id: 'asc' } }, fneCertification: { select: { status: true } } },
  });
  if (!sale) return res.status(404).json({ message: 'Vente introuvable.' });
  const previous = sale.fneCertification;
  const alreadySubmitted = { message: 'Une demande FNE existe déjà. Consultez son statut dans la liste des ventes.' };
  if (previous && previous.status !== 'REJECTED') return res.status(409).json(alreadySubmitted);
  if (sale.status !== 'PAID') {
    return res.status(409).json({ message: 'Seules les ventes encaissées sont disponibles dans ce parcours FNE.' });
  }
  const request = buildFneRequest(sale, input.data, config);
  if (!request) {
    return res.status(422).json({ message: 'Vérifiez les articles, les montants, le mode de paiement et les taux de TVA de la vente.' });
  }
  const data = { request, issuerNcc: config.ncc, submittedById, status: 'SUBMITTING' as const };
  if (previous) {
    const reservation = await prisma.fneCertification.updateMany({
      where: { saleInvoiceId, status: 'REJECTED' },
      data,
    });
    if (!reservation.count) return res.status(409).json(alreadySubmitted);
  } else {
    try {
      await prisma.fneCertification.create({ data: { saleInvoiceId, ...data } });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        return res.status(409).json(alreadySubmitted);
      }
      throw error;
    }
  }

  const result = await sendFneRequest(config, request);
  const certificate = await prisma.fneCertification.update({
    where: { saleInvoiceId },
    data: result,
    select: certificateFields,
  });
  return res.status(result.status === 'ISSUED' ? 201 : 200).json(certificate);
});

export default router;
