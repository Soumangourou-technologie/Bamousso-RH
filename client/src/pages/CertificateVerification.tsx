import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { isAxiosError } from 'axios';
import ExperienceHeader from '../components/ExperienceHeader';
import api from '../utils/api';
import { academyButton, academyCard } from './Academy';

type Verified = { valid: true; holder: string; courseTitle: string; issuedAt: string; code: string };
type State = { kind: 'idle' } | { kind: 'loading' } | { kind: 'valid'; certificate: Verified } | { kind: 'invalid' } | { kind: 'error' };

const formatDate = (iso: string) => new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: 'Africa/Abidjan' }).format(new Date(iso));

/** Page publique : un recruteur vérifie l'authenticité d'un certificat de la Bamousso Académie. */
export default function CertificateVerification() {
  const { code: codeInUrl } = useParams();
  const navigate = useNavigate();
  const [input, setInput] = useState(codeInUrl ?? '');
  const [state, setState] = useState<State>({ kind: 'idle' });

  useEffect(() => {
    if (!codeInUrl) { setState({ kind: 'idle' }); return; }
    let active = true;
    setInput(codeInUrl);
    setState({ kind: 'loading' });
    api.get<Verified>(`/academy/certificates/verify/${encodeURIComponent(codeInUrl)}`)
      .then(({ data }) => { if (active) setState({ kind: 'valid', certificate: data }); })
      .catch(error => { if (active) setState(isAxiosError(error) && error.response?.status === 404 ? { kind: 'invalid' } : { kind: 'error' }); });
    return () => { active = false; };
  }, [codeInUrl]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = input.trim();
    if (code) navigate(`/certificat/${encodeURIComponent(code)}`);
  }

  return (
    <div className="bm-experience"><ExperienceHeader /><main className="min-h-screen bg-surface-base px-4 py-8 text-text-primary">
      <div className="mx-auto max-w-2xl space-y-6">
        <header className="space-y-2 rounded-xl bg-brand-900 p-6 text-white">
          <h1 className="text-3xl font-bold">Vérifier un certificat</h1>
          <p>Saisissez le numéro imprimé en bas d’un certificat de la Bamousso Académie pour confirmer qu’il est authentique.</p>
        </header>

        <form className={academyCard} onSubmit={submit}>
          <label htmlFor="certificate-code" className="block font-semibold">Numéro du certificat</label>
          <input
            id="certificate-code" value={input} onChange={event => setInput(event.target.value)}
            placeholder="BAM-XXXX-XXXX-XXXX" autoComplete="off" spellCheck={false}
            className="w-full rounded-lg border border-surface-border bg-surface-base p-3 font-mono uppercase tracking-wider"
          />
          <button className={academyButton} disabled={!input.trim() || state.kind === 'loading'}>Vérifier</button>
        </form>

        {state.kind === 'loading' && <p role="status" className={academyCard}>Vérification en cours…</p>}

        {state.kind === 'valid' && (
          <section role="status" className={`${academyCard} border-green-600`}>
            <p className="text-lg font-bold text-green-700">✓ Certificat authentique</p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
              <dt className="font-semibold">Titulaire</dt><dd>{state.certificate.holder}</dd>
              <dt className="font-semibold">Formation</dt><dd>{state.certificate.courseTitle}</dd>
              <dt className="font-semibold">Délivré le</dt><dd>{formatDate(state.certificate.issuedAt)}</dd>
              <dt className="font-semibold">Numéro</dt><dd className="font-mono">{state.certificate.code}</dd>
            </dl>
            <p className="text-sm text-slate-600">Ce certificat a été délivré par la Bamousso Académie après réussite du quiz final de la formation.</p>
          </section>
        )}

        {state.kind === 'invalid' && (
          <p role="alert" className="rounded-lg bg-red-50 p-4 font-semibold text-red-800">
            Aucun certificat ne correspond à ce numéro. Vérifiez la saisie : le numéro commence par BAM- et compte 12 caractères après.
          </p>
        )}
        {state.kind === 'error' && (
          <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-800">La vérification n’a pas pu aboutir. Réessayez dans un instant.</p>
        )}

        <Link to="/academie" className="inline-block font-semibold text-brand-primary hover:underline">Découvrir la Bamousso Académie</Link>
      </div>
    </main></div>
  );
}
