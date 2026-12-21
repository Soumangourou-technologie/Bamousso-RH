import { useEffect, useState, type FormEvent } from 'react';
import { isAxiosError } from 'axios';
import api from '../../utils/api';

const endpoint = '/accounting/fne';
const inputClass = 'mt-1 w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-600';
const money = new Intl.NumberFormat('fr-CI', { maximumFractionDigits: 2 });
const date = new Intl.DateTimeFormat('fr-CI', { timeZone: 'Africa/Abidjan', dateStyle: 'short' });

type Certificate = {
  status: 'SUBMITTING' | 'ISSUED' | 'REJECTED' | 'REVIEW_REQUIRED';
  reference: string | null;
  verificationUrl: string | null;
  issuedAt: string | null;
  stickerBalance: number | null;
  updatedAt: string;
};

type SalesPage = {
  connection: { establishment: string; pointOfSale: string } | null;
  sales: {
    id: string;
    invoiceNumber: string;
    createdAt: string;
    clientName: string | null;
    totalTTC: number;
    status: string;
    fneCertification: Certificate | null;
  }[];
  hasMore: boolean;
};

type SaleDetail = {
  id: string;
  invoiceNumber: string;
  clientName: string | null;
  clientPhone: string | null;
  paymentMethod: string;
  totalHT: number;
  totalVAT: number;
  totalTTC: number;
  items: { id: string; quantity: number; unitPrice: number; vatRate: number; product: { name: string } | null }[];
};

const paymentLabels: Record<string, string> = {
  CASH: 'Espèces',
  MOBILE_MONEY: 'Mobile Money',
  CARD: 'Carte bancaire',
  BANK_TRANSFER: 'Virement bancaire',
};

function certificateLabel(certificate: Certificate | null) {
  if (!certificate) return 'À préparer';
  if (certificate.status === 'ISSUED') return 'Émise';
  if (certificate.status === 'REJECTED') return 'Refusée par la DGI';
  if (certificate.status === 'SUBMITTING' && Date.now() - Date.parse(certificate.updatedAt) < 30000) {
    return 'En cours d’envoi';
  }
  return 'À vérifier sur le portail DGI';
}

function errorMessage(error: unknown, fallback: string) {
  const message = isAxiosError(error) ? error.response?.data?.message : null;
  return typeof message === 'string' ? message : fallback;
}

function IssueForm({ sale, connected, onClose, onResult }: {
  sale: SaleDetail;
  connected: boolean;
  onClose: () => void;
  onResult: (message: string) => void;
}) {
  const [template, setTemplate] = useState<'B2C' | 'B2B'>('B2C');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const supported = !!paymentLabels[sale.paymentMethod] && sale.items.length > 0 &&
    sale.items.every(item => [0, 9, 18].includes(item.vatRate));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || !supported || !connected) return;
    const form = new FormData(event.currentTarget);
    setError('');
    setSubmitting(true);
    try {
      const { data } = await api.post<Certificate>(`${endpoint}/${sale.id}/issue`, {
        confirmed: form.get('confirmed') === 'on',
        template,
        ...(template === 'B2B' ? { clientNcc: form.get('clientNcc') } : {}),
        clientCompanyName: form.get('clientCompanyName'),
        clientPhone: form.get('clientPhone'),
        clientEmail: form.get('clientEmail'),
        items: sale.items.map(item => ({
          id: item.id,
          description: form.get(`description-${item.id}`),
          ...(item.vatRate === 0 ? { exemption: form.get(`exemption-${item.id}`) } : {}),
        })),
      });
      onResult(data.status === 'ISSUED'
        ? `Facture FNE émise. Référence DGI ${data.reference}.`
        : data.status === 'REJECTED'
          ? 'La DGI a refusé la demande. Vérifiez les informations client et le raccordement avant de réessayer.'
          : 'L’émission reste à vérifier dans le portail DGI. Consultez le statut de la vente avant toute nouvelle demande.');
    } catch (submissionError) {
      if (isAxiosError(submissionError) && [400, 422, 503].includes(submissionError.response?.status ?? 0)) {
        setError(errorMessage(submissionError, 'Vérifiez les informations saisies.'));
      } else {
        onResult(errorMessage(submissionError, 'L’émission reste à vérifier. Consultez le statut de la vente et le portail DGI.'));
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border border-gray-200 p-4 dark:border-gray-700">
      <h3 className="font-bold">Préparer la FNE de la vente {sale.invoiceNumber}</h3>
      <p className="text-sm">
        {money.format(sale.totalHT)} FCFA HT · TVA {money.format(sale.totalVAT)} FCFA ·
        {' '}{money.format(sale.totalTTC)} FCFA TTC · {paymentLabels[sale.paymentMethod] ?? sale.paymentMethod}
      </p>
      <fieldset disabled={submitting} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            Type de client
            <select className={inputClass} value={template} onChange={event => setTemplate(event.target.value === 'B2B' ? 'B2B' : 'B2C')}>
              <option value="B2C">Particulier (B2C)</option>
              <option value="B2B">Entreprise ou professionnel (B2B)</option>
            </select>
          </label>
          {template === 'B2B' && (
            <label>
              NCC du client
              <input name="clientNcc" className={inputClass} required maxLength={8} pattern="[0-9]{7}[A-Za-z]" />
            </label>
          )}
          <label>
            Nom du client
            <input name="clientCompanyName" className={inputClass} defaultValue={sale.clientName === 'Client de passage' ? '' : sale.clientName ?? ''} required maxLength={200} />
          </label>
          <label>
            Téléphone du client
            <input name="clientPhone" type="tel" className={inputClass} defaultValue={sale.clientPhone?.trim().replace(/\s+/g, '') ?? ''} required />
          </label>
          <label>
            E-mail du client
            <input name="clientEmail" type="email" className={inputClass} required maxLength={254} />
          </label>
        </div>
        <h4 className="font-semibold">Désignation et TVA des articles</h4>
        {sale.items.map((item, index) => (
          <div className="grid gap-3 rounded-lg border border-gray-200 p-3 dark:border-gray-700 sm:grid-cols-2" key={item.id}>
            <label>
              Désignation de la ligne {index + 1}
              <input name={`description-${item.id}`} className={inputClass} defaultValue={item.product?.name ?? ''} required maxLength={200} />
              <span className="block text-xs">{item.quantity} × {money.format(item.unitPrice)} FCFA HT · TVA {item.vatRate} %</span>
            </label>
            {item.vatRate === 0 && (
              <label>
                Régime d’exonération
                <select name={`exemption-${item.id}`} className={inputClass} defaultValue="" required>
                  <option value="" disabled>Sélectionner le régime applicable</option>
                  <option value="TVAC">Exonération conventionnelle (TVAC)</option>
                  <option value="TVAD">Exonération légale (TVAD)</option>
                </select>
              </label>
            )}
          </div>
        ))}
        {!supported && <p role="alert">Cette vente comporte un moyen de paiement, un taux de TVA ou des lignes non pris en charge.</p>}
        <label className="flex items-start gap-2 text-sm">
          <input className="mt-1" type="checkbox" name="confirmed" required />
          <span>J’ai vérifié les informations de la vente et je confirme qu’aucune FNE n’a déjà été émise pour cette vente. La DGI attribuera la date et la référence officielles.</span>
        </label>
      </fieldset>
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-300">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <button type="submit" className="rounded-lg bg-brand-primary px-4 py-2 font-semibold text-white disabled:opacity-50" disabled={submitting || !supported || !connected}>
          {submitting ? 'Envoi en cours…' : 'Émettre la FNE'}
        </button>
        <button type="button" onClick={onClose} className="px-3 py-2" disabled={submitting}>Fermer</button>
      </div>
    </form>
  );
}

export default function FneSales() {
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<SalesPage>();
  const [selected, setSelected] = useState<SaleDetail>();
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    api.get<SalesPage>(endpoint, { params: { page }, signal: controller.signal })
      .then(({ data }) => setResult(data))
      .catch(loadError => {
        if (!controller.signal.aborted) setError(errorMessage(loadError, 'Impossible de charger les ventes.'));
      });
    return () => controller.abort();
  }, [page, refresh]);

  function reload() {
    setResult(undefined);
    setError('');
    setRefresh(value => value + 1);
  }

  async function openSale(id: string) {
    setError('');
    setMessage('');
    setOpening(true);
    try {
      const { data } = await api.get<SaleDetail>(`${endpoint}/${id}`);
      setSelected(data);
    } catch (openError) {
      setError(errorMessage(openError, 'Impossible de charger cette vente.'));
    } finally {
      setOpening(false);
    }
  }

  function changePage(nextPage: number) {
    setResult(undefined);
    setError('');
    setPage(nextPage);
  }

  return (
    <section className="space-y-4 rounded-xl bg-white p-4 text-gray-900 dark:bg-[#1f1f1f] dark:text-gray-100">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold">Facture normalisée électronique</h2>
          <p className="text-sm text-gray-600 dark:text-gray-300">
            {result?.connection
              ? `${result.connection.establishment} · ${result.connection.pointOfSale}`
              : result ? 'Raccordement à la DGI en attente d’activation.' : 'Factures de vente et statut DGI.'}
          </p>
        </div>
        <button type="button" className="rounded-lg border px-3 py-1 text-sm" onClick={reload} disabled={!!selected || opening}>Actualiser</button>
      </div>
      {message && <p role="status">{message}</p>}
      {error && <p role="alert" className="text-red-600 dark:text-red-300">{error}</p>}
      {selected ? (
        <IssueForm key={selected.id} sale={selected} connected={!!result?.connection} onClose={() => setSelected(undefined)} onResult={status => {
          setSelected(undefined);
          setMessage(status);
          reload();
        }} />
      ) : result && (
        <>
          {result.sales.length === 0 ? <p>Aucune vente sur cette page.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-gray-200 dark:border-gray-700">
                    <th scope="col" className="p-2">Facture de vente</th>
                    <th scope="col" className="p-2">Client</th>
                    <th scope="col" className="p-2">Montant TTC</th>
                    <th scope="col" className="p-2">Statut FNE</th>
                    <th scope="col" className="p-2">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {result.sales.map(sale => {
                    const cert = sale.fneCertification;
                    return (
                      <tr key={sale.id} className="border-b border-gray-200 dark:border-gray-700">
                        <td className="p-2">
                          {sale.invoiceNumber}
                          <span className="block text-xs">{date.format(new Date(sale.createdAt))}</span>
                        </td>
                        <td className="p-2">{sale.clientName ?? '—'}</td>
                        <td className="p-2">{money.format(sale.totalTTC)} FCFA</td>
                        <td className="p-2">
                          {certificateLabel(cert)}
                          {cert?.reference && <span className="block font-semibold">{cert.reference}</span>}
                          {cert?.issuedAt && <span className="block text-xs">{date.format(new Date(cert.issuedAt))}</span>}
                          {cert?.stickerBalance === 0 && <span className="block text-xs">Stock de stickers épuisé après cet envoi.</span>}
                        </td>
                        <td className="p-2">
                          {cert?.verificationUrl ? (
                            <a href={cert.verificationUrl} target="_blank" rel="noopener noreferrer" className="underline">Vérifier sur la DGI</a>
                          ) : sale.status === 'PAID' && (!cert || cert.status === 'REJECTED') && (
                            <button type="button" onClick={() => void openSale(sale.id)} disabled={opening} className="rounded-lg border px-3 py-1">
                              {cert ? 'Corriger la demande' : 'Préparer la FNE'}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <div className="flex items-center gap-3 text-sm">
            <button type="button" onClick={() => changePage(page - 1)} disabled={page === 1 || opening} className="rounded-lg border px-3 py-1 disabled:opacity-40">Précédent</button>
            <span>Page {page}</span>
            <button type="button" onClick={() => changePage(page + 1)} disabled={!result.hasMore || opening} className="rounded-lg border px-3 py-1 disabled:opacity-40">Suivant</button>
          </div>
        </>
      )}
      {!result && !error && <p role="status">Chargement des ventes…</p>}
    </section>
  );
}
