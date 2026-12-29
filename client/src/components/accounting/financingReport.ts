import { saveAs } from 'file-saver';

export type FinancingReport = {
  companyName: string;
  start: string;
  end: string;
  invoices: {
    invoiceNumber: string;
    createdAt: string;
    totalHT: number;
    totalVAT: number;
    totalTTC: number;
    status: string;
    paymentMethod: string;
  }[];
  transactions: {
    date: string;
    title: string;
    reference: string | null;
    category: string;
    type: 'INCOME' | 'EXPENSE';
    amount: number;
  }[];
};

const invoiceStatuses: Record<string, string> = {
  PAID: 'Payée',
  PENDING: 'En attente',
  CANCELLED: 'Annulée',
};

const paymentMethods: Record<string, string> = {
  CASH: 'Espèces',
  MOBILE_MONEY: 'Mobile Money',
  BANK_TRANSFER: 'Virement bancaire',
  CARD: 'Carte',
};

const accountingNotes = [
  'Le chiffre d’affaires HT et le montant facturé TTC proviennent des factures de vente non annulées.',
  'Les paiements déclarés proviennent des factures marquées payées et sont classés par date de facture.',
  'Les encaissements et décaissements proviennent du journal de trésorerie, selon la date du mouvement.',
  'Une même vente peut apparaître dans les factures, les paiements et la trésorerie. Ces colonnes se lisent séparément.',
];

function emptyTotals() {
  return { revenueHT: 0, billedTTC: 0, paidTTC: 0, income: 0, expenses: 0 };
}

export function summarizeFinancingReport(report: FinancingReport) {
  const monthly = new Map<string, ReturnType<typeof emptyTotals>>();
  const cursor = new Date(report.start.slice(0, 7) + '-01T00:00:00Z');
  const endDate = new Date(report.end + 'T23:59:59Z').getTime();

  while (cursor.getTime() <= endDate) {
    monthly.set(cursor.toISOString().slice(0, 7), emptyTotals());
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }

  const totals = emptyTotals();
  for (const invoice of report.invoices) {
    if (invoice.status === 'CANCELLED') continue;
    const month = monthly.get(invoice.createdAt.slice(0, 7));
    if (!month) continue;
    const paid = invoice.status === 'PAID' ? invoice.totalTTC : 0;
    for (const target of [month, totals]) {
      target.revenueHT += invoice.totalHT;
      target.billedTTC += invoice.totalTTC;
      target.paidTTC += paid;
    }
  }

  for (const transaction of report.transactions) {
    const month = monthly.get(transaction.date.slice(0, 7));
    if (!month) continue;
    const column = transaction.type === 'INCOME' ? 'income' : 'expenses';
    month[column] += transaction.amount;
    totals[column] += transaction.amount;
  }

  return {
    totals,
    months: Array.from(monthly, ([month, amounts]) => ({ month, ...amounts })),
  };
}

const amountFormat = '#,##0.00';

export async function downloadFinancingReport(report: FinancingReport) {
  // Chargée seulement au clic, et son import diffère entre le site en ligne et le développement.
  const excel: any = await import('exceljs');
  const ExcelJS = excel.Workbook ? excel : (excel.default ?? excel);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Bamousso RH';
  const { totals, months } = summarizeFinancingReport(report);
  const overview = workbook.addWorksheet('Synthèse');
  overview.columns = [{ width: 46 }, { width: 80 }];
  overview.addRows([
    ['Dossier de financement PMU', report.companyName],
    ['Période', report.start + ' au ' + report.end],
    ['Devise', 'FCFA'],
    [],
    ['Chiffre d’affaires facturé HT', totals.revenueHT],
    ['Facturation TTC', totals.billedTTC],
    ['Paiements déclarés TTC', totals.paidTTC],
    ['Encaissements de trésorerie', totals.income],
    ['Décaissements de trésorerie', totals.expenses],
    ['Flux net de trésorerie', totals.income - totals.expenses],
    [],
    ['Lecture du rapport'],
    ...accountingNotes.map(note => [note]),
  ]);
  for (let row = 5; row <= 10; row++) overview.getCell(row, 2).numFmt = amountFormat;
  for (let row = 13; row <= 16; row++) {
    overview.mergeCells(row, 1, row, 2);
    overview.getCell(row, 1).alignment = { wrapText: true };
    overview.getRow(row).height = 30;
  }

  const evolution = workbook.addWorksheet('Évolution mensuelle');
  evolution.columns = [
    { header: 'Mois', key: 'month', width: 14 },
    { header: 'CA HT', key: 'revenueHT', width: 20, style: { numFmt: amountFormat } },
    { header: 'Facturé TTC', key: 'billedTTC', width: 20, style: { numFmt: amountFormat } },
    { header: 'Paiements déclarés TTC', key: 'paidTTC', width: 27, style: { numFmt: amountFormat } },
    { header: 'Encaissements', key: 'income', width: 20, style: { numFmt: amountFormat } },
    { header: 'Décaissements', key: 'expenses', width: 20, style: { numFmt: amountFormat } },
  ];
  evolution.addRows(months);

  const invoices = workbook.addWorksheet('Factures');
  invoices.columns = [
    { header: 'Date de facture', key: 'date', width: 18 },
    { header: 'N° de facture', key: 'invoiceNumber', width: 22 },
    { header: 'Statut', key: 'status', width: 18 },
    { header: 'Montant HT', key: 'totalHT', width: 20, style: { numFmt: amountFormat } },
    { header: 'TVA', key: 'totalVAT', width: 20, style: { numFmt: amountFormat } },
    { header: 'Montant TTC', key: 'totalTTC', width: 20, style: { numFmt: amountFormat } },
  ];
  invoices.addRows(report.invoices.map(invoice => ({
    ...invoice,
    date: invoice.createdAt.slice(0, 10),
    status: invoiceStatuses[invoice.status] ?? invoice.status,
  })));

  const payments = workbook.addWorksheet('Paiements déclarés');
  payments.columns = [
    { header: 'Date de facture', key: 'date', width: 18 },
    { header: 'N° de facture', key: 'invoiceNumber', width: 22 },
    { header: 'Mode de paiement', key: 'paymentMethod', width: 24 },
    { header: 'Montant TTC', key: 'totalTTC', width: 20, style: { numFmt: amountFormat } },
  ];
  payments.addRows(report.invoices.filter(invoice => invoice.status === 'PAID').map(invoice => ({
    ...invoice,
    date: invoice.createdAt.slice(0, 10),
    paymentMethod: paymentMethods[invoice.paymentMethod] ?? invoice.paymentMethod,
  })));

  for (const [name, type] of [['Encaissements', 'INCOME'], ['Décaissements', 'EXPENSE']]) {
    const sheet = workbook.addWorksheet(name);
    sheet.columns = [
      { header: 'Date du mouvement', key: 'date', width: 22 },
      { header: 'Motif', key: 'title', width: 46 },
      { header: 'Catégorie', key: 'category', width: 24 },
      { header: 'Référence', key: 'reference', width: 24 },
      { header: 'Montant', key: 'amount', width: 20, style: { numFmt: amountFormat } },
    ];
    sheet.addRows(report.transactions.filter(transaction => transaction.type === type).map(transaction => ({
      ...transaction,
      date: transaction.date.slice(0, 10),
    })));
  }

  for (const sheet of workbook.worksheets) {
    const header = sheet.getRow(1);
    header.height = 23;
    header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF144539' } };
    if (sheet !== overview) {
      sheet.views = [{ state: 'frozen', ySplit: 1 }];
      sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: sheet.columnCount } };
    }
  }

  const buffer = await workbook.xlsx.writeBuffer();
  saveAs(
    new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    'Bamousso_Financement_PMU_' + report.start + '_' + report.end + '.xlsx',
  );
}
