// @vitest-environment node
import ExcelJS from 'exceljs';
import { describe, expect, it, vi } from 'vitest';
import { saveAs } from 'file-saver';
import { downloadFinancingReport, summarizeFinancingReport, type FinancingReport } from '../accounting/financingReport';

vi.mock('file-saver', () => ({ saveAs: vi.fn() }));

const report: FinancingReport = {
  companyName: 'Entreprise de test',
  start: '2026-09-01',
  end: '2026-11-30',
  invoices: [
    { invoiceNumber: 'FAC-1', createdAt: '2026-09-10T08:00:00Z', totalHT: 10000, totalVAT: 1800, totalTTC: 11800, status: 'PAID', paymentMethod: 'MOBILE_MONEY' },
    { invoiceNumber: 'FAC-2', createdAt: '2026-09-12T08:00:00Z', totalHT: 5000, totalVAT: 0, totalTTC: 5000, status: 'PENDING', paymentMethod: 'CASH' },
    { invoiceNumber: 'FAC-3', createdAt: '2026-09-13T08:00:00Z', totalHT: 2000, totalVAT: 0, totalTTC: 2000, status: 'CANCELLED', paymentMethod: 'CASH' },
  ],
  transactions: [
    { date: '2026-11-30T23:59:00Z', type: 'INCOME', amount: 11800, reference: 'FAC-1', title: 'Règlement de la facture', category: 'Vente' },
    { date: '2026-11-30T23:59:00Z', type: 'INCOME', amount: 20000, reference: null, title: 'Apport', category: 'Financement' },
    { date: '2026-11-30T23:59:00Z', type: 'EXPENSE', amount: 2500, reference: null, title: 'Fournitures', category: 'Achat' },
  ],
};

describe('Rapport de financement', () => {
  it('sépare la facturation et la trésorerie et conserve les mois sans mouvement', () => {
    const { totals, months } = summarizeFinancingReport(report);
    expect(totals).toEqual({ revenueHT: 15000, billedTTC: 16800, paidTTC: 11800, income: 31800, expenses: 2500 });
    expect(months.map(month => month.month)).toEqual(['2026-09', '2026-10', '2026-11']);
    expect(months.map(month => month.revenueHT)).toEqual([15000, 0, 0]);
    expect(months.map(month => month.income)).toEqual([0, 0, 31800]);
  });

  it('exporte les données dans un classeur lisible et les montants en cellules numériques', async () => {
    await downloadFinancingReport(report);
    const [file, filename] = vi.mocked(saveAs).mock.calls[0];
    expect(filename).toBe('Bamousso_Financement_PMU_2026-09-01_2026-11-30.xlsx');
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await (file as Blob).arrayBuffer());
    expect(workbook.getWorksheet('Synthèse')?.getCell('B5').value).toBe(15000);
    expect(workbook.getWorksheet('Factures')?.rowCount).toBe(4);
    expect(workbook.getWorksheet('Paiements déclarés')?.rowCount).toBe(2);
    expect(workbook.getWorksheet('Encaissements')?.getCell('E2').value).toBe(11800);
  });
});
