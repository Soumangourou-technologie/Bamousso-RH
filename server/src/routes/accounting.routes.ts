import express from 'express';
import { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { authenticate, type AuthRequest } from '../middleware/auth.js';

const router = express.Router();
const prisma = new PrismaClient();

// Rôles qui ont d'office accès à toute la comptabilité.
const ACCOUNTING_ROLES = ['COMPANY_ADMIN', 'HR_MANAGER', 'HR_ASSISTANT', 'RH', 'COMPTABLE', 'SUPER_ADMIN'];

// Permissions accordées par un rôle personnalisé (page « Rôles » de l'entreprise).
// Avant, seules les fonctions ci-dessus comptaient : un employé à qui l'on donnait
// « Voir la comptabilité » ou « Valider les notes de frais » était quand même refusé.
const customPermissions = async (req: any): Promise<string[]> => {
  if (req.accountingPermissions) return req.accountingPermissions;
  const dbUser = await prisma.user.findUnique({
    where: { id: req.user.id },
    select: { customRole: { select: { permissions: true } } },
  });
  req.accountingPermissions = dbUser?.customRole?.permissions ?? [];
  return req.accountingPermissions;
};

const hasAccountingRight = async (req: any, anyOf: string[]) =>
  ACCOUNTING_ROLES.includes(req.user.role) || (await customPermissions(req)).some(p => anyOf.includes(p));

const requireAccounting = (...anyOf: string[]) => async (req: any, res: any, next: any) => {
  try {
    if (await hasAccountingRight(req, anyOf)) return next();
    return res.status(403).json({ message: 'Accès refusé : cette action demande un droit sur la comptabilité.' });
  } catch {
    return res.status(500).json({ message: 'Vérification des droits impossible.' });
  }
};

const canSeeTreasury = requireAccounting('view_accounting', 'manage_accounting');
const canWriteTreasury = requireAccounting('manage_accounting');
const canValidateExpenses = requireAccounting('manage_expenses', 'manage_accounting');

// Dossier de financement PMU : factures de vente et mouvements de trésorerie sur une période.
const financingPeriod = z.object({ start: z.iso.date(), end: z.iso.date() })
  .refine(({ start, end }) => start <= end);

router.get('/financing-report', authenticate, canSeeTreasury, async (req: AuthRequest, res) => {
  const companyId = req.user?.companyId;
  if (!companyId) return res.status(403).json({ message: 'Sélectionnez un compte entreprise.' });

  const period = financingPeriod.safeParse(req.query);
  if (!period.success) return res.status(400).json({ message: 'La période sélectionnée est invalide.' });

  const { start, end } = period.data;
  const endExclusive = new Date(`${end}T00:00:00Z`);
  endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);
  const dates = { gte: new Date(`${start}T00:00:00Z`), lt: endExclusive };

  try {
    const [company, invoices, transactions] = await prisma.$transaction([
      prisma.company.findUnique({ where: { id: companyId }, select: { name: true } }),
      prisma.saleInvoice.findMany({
        where: { companyId, createdAt: dates },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: {
          invoiceNumber: true, createdAt: true, totalHT: true, totalVAT: true, totalTTC: true,
          status: true, paymentMethod: true,
        },
      }),
      prisma.companyTransaction.findMany({
        where: { companyId, date: dates, type: { in: ['INCOME', 'EXPENSE'] } },
        orderBy: [{ date: 'asc' }, { id: 'asc' }],
        select: { date: true, title: true, reference: true, category: true, type: true, amount: true },
      }),
    ], { isolationLevel: 'RepeatableRead' });

    if (!company) return res.status(404).json({ message: 'Entreprise introuvable.' });
    res.set('Cache-Control', 'private, no-store');
    return res.json({ companyName: company.name, start, end, invoices, transactions });
  } catch (error) {
    console.error('[accounting] Financing report export failed', error instanceof Error ? error.name : 'UnknownError');
    return res.status(500).json({ message: 'Impossible de charger le rapport de financement.' });
  }
});

// ==========================================
// --- TRANSACTIONS (FLUX DE TRÉSORERIE) ---
// ==========================================

// Obtenir toutes les transactions de l'entreprise
router.get('/transactions', authenticate, canSeeTreasury, async (req: any, res: any) => {
  try {
    const transactions = await prisma.companyTransaction.findMany({
      where: { companyId: req.user.companyId },
      orderBy: { date: 'desc' }
    });
    res.json(transactions);
  } catch (error) {
    res.status(500).json({ message: 'Erreur lors de la récupération des transactions', error });
  }
});

// Ajouter une transaction
router.post('/transactions', authenticate, canWriteTreasury, async (req: any, res: any) => {
  try {
    const { title, amount, type, category, reference, description, date } = req.body;
    
    if (!title || !amount || !type || !category) {
      return res.status(400).json({ message: 'Tous les champs obligatoires doivent être remplis' });
    }

    const transaction = await prisma.companyTransaction.create({
      data: {
        title,
        amount: parseFloat(amount),
        type,
        category,
        reference,
        description,
        date: date ? new Date(date) : undefined,
        companyId: req.user.companyId
      }
    });
    res.status(201).json(transaction);
  } catch (error) {
    res.status(500).json({ message: 'Erreur lors de la création de la transaction', error });
  }
});

// ==========================================
// --- NOTES DE FRAIS (EXPENSES)          ---
// ==========================================

// Obtenir toutes les notes de frais (Admin/Comptable voit tout)
router.get('/expenses', authenticate, async (req: any, res: any) => {
  try {
    // Si l'utilisateur est un simple employé, il ne voit que ses notes
    const isAccounting = await hasAccountingRight(req, ['manage_expenses', 'manage_accounting', 'view_accounting']);
    
    const expenses = await prisma.expenseReport.findMany({
      where: { 
        companyId: req.user.companyId,
        ...(isAccounting ? {} : { employeeId: req.user.id })
      },
      include: {
        employee: { select: { firstName: true, lastName: true, jobTitle: true } },
        approvedBy: { select: { firstName: true, lastName: true } }
      },
      orderBy: { date: 'desc' }
    });
    res.json(expenses);
  } catch (error) {
    res.status(500).json({ message: 'Erreur lors de la récupération des notes de frais', error });
  }
});

// Soumettre une nouvelle note de frais (N'importe quel employé)
router.post('/expenses', authenticate, async (req: any, res: any) => {
  try {
    const { title, amount, category, description, date, receiptUrl } = req.body;
    
    if (!title || !amount) {
      return res.status(400).json({ message: 'Le titre et le montant sont obligatoires' });
    }

    const expense = await prisma.expenseReport.create({
      data: {
        title,
        amount: parseFloat(amount),
        category: category || 'AUTRE',
        description,
        date: date ? new Date(date) : undefined,
        receiptUrl,
        employeeId: req.user.id,
        companyId: req.user.companyId
      }
    });
    res.status(201).json(expense);
  } catch (error) {
    res.status(500).json({ message: 'Erreur lors de la création de la note de frais', error });
  }
});

// Mettre à jour le statut d'une note de frais (Comptable/Admin uniquement)
router.patch('/expenses/:id/status', authenticate, canValidateExpenses, async (req: any, res: any) => {
  try {
    const { id } = req.params;
    const { status } = req.body; // APPROVED, REJECTED, PAID

    const expense = await prisma.expenseReport.findFirst({
      where: { id, companyId: req.user.companyId }
    });

    if (!expense) return res.status(404).json({ message: 'Note de frais introuvable' });

    const allowedNext: Record<string, string[]> = { PENDING: ['APPROVED', 'REJECTED'], APPROVED: ['PAID'] };
    if (!allowedNext[expense.status]?.includes(status)) {
      return res.status(400).json({ message: 'Ce changement de statut n\'est pas possible.' });
    }
    // Un employé ne valide pas sa propre note de frais (sauf le dirigeant).
    if (expense.employeeId === req.user.id && !['COMPANY_ADMIN', 'SUPER_ADMIN'].includes(req.user.role)) {
      return res.status(403).json({ message: 'Vous ne pouvez pas valider votre propre note de frais.' });
    }

    const updatedExpense = await prisma.expenseReport.update({
      where: { id },
      data: { 
        status,
        approvedById: req.user.id
      }
    });

    // Si on marque comme payée, on peut optionnellement générer une transaction automatique
    if (status === 'PAID') {
      await prisma.companyTransaction.create({
        data: {
          title: `Remboursement NDF : ${expense.title}`,
          amount: expense.amount,
          type: 'EXPENSE',
          category: 'Remboursement Frais',
          reference: `NDF-${expense.id.substring(0, 8)}`,
          companyId: req.user.companyId
        }
      });
    }

    res.json(updatedExpense);
  } catch (error) {
    res.status(500).json({ message: 'Erreur lors de la mise à jour de la note de frais', error });
  }
});

// ==========================================
// --- STATISTIQUES (TABLEAU DE BORD)     ---
// ==========================================
router.get('/stats', authenticate, async (req: any, res: any) => {
  try {
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const seesTreasury = await hasAccountingRight(req, ['view_accounting', 'manage_accounting']);
    const seesAllExpenses = await hasAccountingRight(req, ['manage_expenses', 'manage_accounting', 'view_accounting']);
    if (!seesTreasury) {
      const pendingExpenseReports = await prisma.expenseReport.count({
        where: { companyId: req.user.companyId, status: 'PENDING', ...(seesAllExpenses ? {} : { employeeId: req.user.id }) },
      });
      return res.json({ monthIncome: 0, monthExpense: 0, pendingExpenseReports, canSeeTreasury: false, canValidateExpenses: seesAllExpenses });
    }

    // Entrées du mois
    const incomes = await prisma.companyTransaction.aggregate({
      where: {
        companyId: req.user.companyId,
        type: 'INCOME',
        date: { gte: startOfMonth }
      },
      _sum: { amount: true }
    });

    // Sorties du mois
    const expenses = await prisma.companyTransaction.aggregate({
      where: {
        companyId: req.user.companyId,
        type: 'EXPENSE',
        date: { gte: startOfMonth }
      },
      _sum: { amount: true }
    });

    // Notes de frais en attente
    const pendingExpenses = await prisma.expenseReport.count({
      where: {
        companyId: req.user.companyId,
        status: 'PENDING'
      }
    });

    res.json({
      monthIncome: incomes._sum.amount || 0,
      monthExpense: expenses._sum.amount || 0,
      pendingExpenseReports: pendingExpenses,
      canSeeTreasury: true,
      canValidateExpenses: true,
    });
  } catch (error) {
    res.status(500).json({ message: 'Erreur lors de la récupération des statistiques', error });
  }
});

export default router;
