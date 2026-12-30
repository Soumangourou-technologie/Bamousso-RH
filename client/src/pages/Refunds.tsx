import { useEffect, useState, type FormEvent } from 'react';
import { isAxiosError } from 'axios';
import { labels, reasons, guaranteeDays } from '@shared/refunds';
import api from '../utils/api';
import { BillingFrame, action, field, surface } from './Discovery';

type Purchase = { id: string; amount: number; currency: string; reference: string; paidAt: string | null };
type Claim = { reason: string; comment?: string; status: keyof typeof labels; createdAt: string; response?: string };
type Account = { eligible: boolean; message?: string; deadline?: string; payment?: Purchase; request?: Claim };
type Review = Claim & { id: string; payment: Purchase & { company: { name: string }; providerRef?: string; externalId?: string } };
const date = (value: string) => new Date(value).toLocaleString('fr-FR', { timeZone: 'Africa/Abidjan', dateStyle: 'medium', timeStyle: 'short' });
const failure = (err: unknown) => isAxiosError(err) && typeof err.response?.data?.message === 'string'
  ? err.response.data.message : 'Service indisponible. Réessayez dans quelques instants.';

function Receipt({ payment }: { payment: Purchase }) {
  return <div className="break-words">
    <strong>{payment.amount.toLocaleString('fr-FR')} {payment.currency === 'XOF' ? 'FCFA' : payment.currency}</strong>
    {payment.paidAt && <span> · {date(payment.paidAt)}</span>}
    <p className="text-sm">Référence · {payment.reference}</p>
  </div>;
}

function Status({ item }: { item: Claim }) {
  return <div className="space-y-2 break-words">
    <h2 className="text-lg font-bold">{labels[item.status]}</h2>
    <p>Demande du {date(item.createdAt)} · {item.reason}</p>
    {item.comment && <p>{item.comment}</p>}
    {item.response && <p className="rounded-xl bg-surface-tonal p-3">Réponse de Bamousso — {item.response}</p>}
  </div>;
}

export function RefundPage() {
  const [data, setData] = useState<Account>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [version, reload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setData(undefined);
    setError('');
    api.get<Account>('/refunds', { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setData(result.data); })
      .catch(err => { if (!controller.signal.aborted) setError(failure(err)); });
    return () => controller.abort();
  }, [version]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || !data?.payment || !data.eligible || data.request) return;
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    try {
      await api.post('/refunds', { paymentId: data.payment.id, reason: form.get('reason'), comment: form.get('comment') });
      reload(x => x + 1);
    } catch (err) {
      if (isAxiosError(err) && err.response?.status === 409) reload(x => x + 1);
      else setError(failure(err));
    } finally { setBusy(false); }
  }

  return <BillingFrame>
    <div className="mx-auto max-w-2xl space-y-5">
      <h1 className="text-3xl font-bold">Demande de remboursement</h1>
      <p>La garantie couvre le premier abonnement mensuel Entreprise pendant {guaranteeDays} jours à partir de son activation. Les options, les renouvellements et les forfaits annuels sont exclus de cette garantie commerciale, sans préjudice de vos droits légaux.</p>
      {error && <p role="alert">{error}</p>}
      {!data && !error && <p role="status">Consultation du paiement…</p>}
      {data && <section className={surface}>
        {data.payment && <Receipt payment={data.payment} />}
        {data.request ? <Status item={data.request} /> : data.eligible ?
          <form onSubmit={submit} className="space-y-4">
            {data.deadline && <p>Envoyez votre demande avant le {date(data.deadline)} (heure d’Abidjan).</p>}
            <label className="block">Quel est le motif de votre demande ?
              <select className={field} name="reason" required defaultValue="">
                <option value="" disabled>Choisir un motif</option>
                {reasons.map(reason => <option key={reason}>{reason}</option>)}
              </select>
            </label>
            <label className="block">Commentaire (facultatif)
              <textarea name="comment" className={field} rows={4} maxLength={1000} placeholder="Décrivez votre difficulté, sans code secret ni coordonnées bancaires." />
            </label>
            <p className="text-sm">L’équipe examinera votre demande. Vous gardez l’accès à vos outils jusqu’à confirmation du remboursement intégral de la période concernée.</p>
            <button className={action} disabled={busy}>{busy ? 'Envoi…' : 'Envoyer ma demande'}</button>
          </form> : <p>{data.message}</p>}
      </section>}
      <button className="underline" disabled={busy} onClick={() => reload(x => x + 1)}>Actualiser le suivi</button>
    </div>
  </BillingFrame>;
}

function ReviewCard({ item, refresh }: { item: Review; refresh: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function process(form?: FormData) {
    if (busy) return;
    setBusy(true);
    setError('');
    const path = '/refunds/admin/' + item.id;
    try {
      if (form) await api.patch(path, Object.fromEntries(form));
      else await api.post(path + '/verify');
      refresh();
    } catch (err) { setError(failure(err)); }
    finally { setBusy(false); }
  }
  return <article className={surface}>
    <h2 className="text-xl font-bold">{item.payment.company.name}</h2>
    <Receipt payment={item.payment} />
    <p className="break-all">GeniusPay · {item.payment.providerRef || item.payment.externalId}</p>
    <Status item={item} />
    {item.status === 'REQUESTED' && <form className="space-y-3" onSubmit={e => { e.preventDefault(); void process(new FormData(e.currentTarget)); }}>
      <label className="block">Décision
        <select name="status" className={field} required defaultValue="">
          <option disabled value="">Sélectionner</option><option value="APPROVED">Accepter</option><option value="REJECTED">Refuser</option>
        </select>
      </label>
      <label className="block">Réponse visible par le client
        <textarea name="response" className={field} required minLength={3} maxLength={500} />
      </label>
      <p>La décision est définitive. Accepter la demande ne déclenche aucun transfert.</p>
      <button className={action} disabled={busy}>Enregistrer la décision</button>
    </form>}
    {item.status === 'APPROVED' && <>
      <p>Vérifiez le statut dans GeniusPay avant d’effectuer le remboursement intégral. Après le transfert, vérifiez sa confirmation ici.</p>
      <button className={action} disabled={busy} onClick={() => void process()}>Vérifier auprès de GeniusPay</button>
    </>}
    {error && <p role="alert">{error}</p>}
  </article>;
}

export function RefundAdmin() {
  const [data, setData] = useState<{items: Review[]; more: boolean}>();
  const [page, setPage] = useState(1);
  const [version, reload] = useState(0);
  const [error, setError] = useState('');
  const refresh = () => reload(x => x + 1);
  useEffect(() => {
    const controller = new AbortController();
    setData(undefined);
    setError('');
    api.get('/refunds/admin', { params: { page }, signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setData(result.data); })
      .catch(err => { if (!controller.signal.aborted) setError(failure(err)); });
    return () => controller.abort();
  }, [page,version]);
  return <main className="mx-auto max-w-3xl space-y-5 text-text-primary">
    <h1 className="text-3xl font-bold">Remboursements</h1>
    <button className="underline" onClick={refresh}>Actualiser</button>
    {error ? <p role="alert">{error}</p> : !data ? <p>Chargement…</p> : !data.items.length && <p>Aucune demande.</p>}
    {data?.items.map(item => <ReviewCard key={item.id} item={item} refresh={refresh} />)}
    <nav className="flex gap-4">
      {page > 1 && <button onClick={() => setPage(page-1)}>Précédent</button>}
      {data?.more && <button onClick={() => setPage(page+1)}>Suivant</button>}
    </nav>
  </main>;
}
