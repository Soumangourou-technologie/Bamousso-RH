import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import api from '../../utils/api';
import { downloadFinancingReport, summarizeFinancingReport, type FinancingReport } from './financingReport';

const currency = new Intl.NumberFormat('fr-CI', { maximumFractionDigits: 2 });
const monthName = new Intl.DateTimeFormat('fr-CI', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const dateInput = 'block w-full rounded-lg border border-surface-border bg-surface-base px-3 py-2 text-text-primary';

function initialPeriod() {
  const today = new Date();
  const start = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 5, 1));
  return { start: start.toISOString().slice(0, 10), end: today.toISOString().slice(0, 10) };
}

export default function FinancingReportPanel({ refreshTrigger }: { refreshTrigger: number }) {
  const [period, setPeriod] = useState(initialPeriod);
  const [report, setReport] = useState<FinancingReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');

  useEffect(() => {
    setReport(null);
    setError('');
    setExportError('');
    if (!period.start || !period.end || period.start > period.end) {
      setLoading(false);
      setError('Choisissez une date de début et une date de fin dans le bon ordre.');
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    void api.get<FinancingReport>('/accounting/financing-report', {
      params: period,
      signal: controller.signal,
    }).then(({ data }) => {
      if (!controller.signal.aborted) setReport(data);
    }).catch(() => {
      if (!controller.signal.aborted) setError('Impossible de charger le rapport. Réessayez en actualisant la page.');
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [period, refreshTrigger]);

  const currentReport = report?.start === period.start && report.end === period.end ? report : null;
  const summary = currentReport ? summarizeFinancingReport(currentReport) : null;

  async function exportReport() {
    if (!currentReport || exporting) return;
    setExporting(true);
    setExportError('');
    try {
      await downloadFinancingReport(currentReport);
    } catch {
      setExportError('Le fichier Excel n’a pas pu être créé. Réessayez.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <section className="space-y-5 rounded-2xl border border-surface-border bg-surface-panel p-4 text-text-primary sm:p-6" aria-labelledby="financing-title">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="financing-title" className="text-xl font-bold">Dossier de financement PMU</h2>
          <p className="mt-1 text-sm text-text-secondary">Évolution du chiffre d’affaires, facturation, paiements et trésorerie.</p>
        </div>
        <button type="button" disabled={!currentReport || loading || exporting} onClick={() => void exportReport()}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-brand-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          <Download size={17} aria-hidden="true" />
          {exporting ? 'Création du fichier…' : 'Exporter le rapport Excel'}
        </button>
      </div>

      <div className="grid max-w-md gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm font-medium">
          <span>Du</span>
          <input type="date" value={period.start} onChange={event => setPeriod({ ...period, start: event.target.value })} className={dateInput} />
        </label>
        <label className="space-y-1 text-sm font-medium">
          <span>Au</span>
          <input type="date" value={period.end} onChange={event => setPeriod({ ...period, end: event.target.value })} className={dateInput} />
        </label>
      </div>

      {loading && <p role="status">Chargement du rapport…</p>}
      {(error || exportError) && <p role="alert" className="text-sm text-red-600 dark:text-red-300">{error || exportError}</p>}

      {summary && (
        <>
          <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {([
              ['Chiffre d’affaires HT', summary.totals.revenueHT],
              ['Facturé TTC', summary.totals.billedTTC],
              ['Paiements déclarés TTC', summary.totals.paidTTC],
              ['Encaissements', summary.totals.income],
            ] as const).map(([label, value]) => (
              <div key={label} className="rounded-xl border border-surface-border bg-surface-base p-4">
                <dt className="text-sm text-text-secondary">{label}</dt>
                <dd className="mt-2 text-lg font-bold tabular-nums">{currency.format(value)} FCFA</dd>
              </div>
            ))}
          </dl>
          {currentReport?.invoices.length === 0 && currentReport.transactions.length === 0 &&
            <p className="text-sm text-text-secondary">Aucune facture ni aucun mouvement enregistré sur cette période.</p>}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-sm">
              <caption className="pb-2 text-left font-semibold">Évolution mensuelle en FCFA</caption>
              <thead>
                <tr className="border-b border-surface-border">
                  {['Mois', 'CA HT', 'Facturé TTC', 'Paiements déclarés', 'Encaissements', 'Décaissements'].map(label => (
                    <th key={label} scope="col" className="px-2 py-3">{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {summary.months.map(month => (
                  <tr key={month.month} className="border-b border-surface-border tabular-nums">
                    <th scope="row" className="px-2 py-3 font-medium capitalize">{monthName.format(new Date(month.month + '-01T00:00:00Z'))}</th>
                    {[month.revenueHT, month.billedTTC, month.paidTTC, month.income, month.expenses].map((amount, index) => (
                      <td key={index} className="px-2 py-3">{currency.format(amount)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-sm text-text-secondary">Le CA exclut les factures annulées. Les paiements déclarés suivent la date de facture. Les encaissements et décaissements suivent les mouvements du journal de trésorerie.</p>
        </>
      )}
    </section>
  );
}
