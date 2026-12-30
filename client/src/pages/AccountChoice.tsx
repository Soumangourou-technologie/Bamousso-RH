import { useState, type FormEvent } from 'react';
import { isAxiosError } from 'axios';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import api from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { loginDestination } from '../utils/navigation';
import ExperienceHeader from '../components/ExperienceHeader';

const box = 'space-y-4 rounded-2xl border border-surface-border bg-surface-panel p-6';
const button = 'inline-block rounded-lg bg-brand-900 px-4 py-2 font-semibold text-white hover:bg-brand-700 disabled:opacity-50';
const field = 'mt-1 block w-full rounded-lg border border-surface-border bg-surface-tonal p-2 text-text-primary';

export default function AccountChoice() {
  const { state } = useLocation();
  return <div className="bm-experience"><ExperienceHeader /><main className="min-h-screen bg-surface-base px-4 py-10 text-text-primary">
    <div className="mx-auto max-w-4xl space-y-5">
      <Link to="/" className="text-brand-primary underline">Accueil Bamousso</Link>
      <p className="bm-eyebrow">Bamousso · La mère des RH</p>
      <h1 className="text-3xl font-bold text-text-primary">Quel compte souhaitez-vous créer ?</h1>
      <div className="grid gap-4 md:grid-cols-2">
        <section className={box}>
          <h2 className="text-xl font-bold text-text-primary">Compte entreprise</h2>
          <p>Inscrivez-vous gratuitement. Explorez les outils de gestion, puis activez votre abonnement quand vous êtes prêt.</p>
          <Link className={button} to="/register/entreprise" state={state}>Créer un compte entreprise</Link>
        </section>
        <section className={box}>
          <h2 className="text-xl font-bold text-text-primary">Compte personnel</h2>
          <p>Consultez les offres d’emploi, déposez votre CV et suivez les formations de Bamousso Académie.</p>
          <Link className={button} to="/register/personnel" state={state}>Créer un compte personnel</Link>
        </section>
      </div>
      <Link to="/login" className="text-brand-primary underline">J’ai déjà un compte</Link>
    </div>
  </main></div>;
}

export function PersonalRegistration() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const { state } = useLocation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const data = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const result = await api.post('/auth/register', data);
      login(result.data.user, null);
      navigate(loginDestination('PERSONAL', state?.from), { replace: true });
    } catch (err) {
      setError(isAxiosError(err) ? err.response?.data?.message ?? 'Inscription indisponible.' : 'Inscription indisponible.');
    } finally { setBusy(false); }
  }
  return <div className="bm-experience"><ExperienceHeader /><main className="min-h-screen bg-surface-base px-4 py-10 text-text-primary">
    <form onSubmit={submit} className={`mx-auto max-w-lg ${box}`}>
      <Link to="/particulier" className="text-brand-primary underline">Retour à l’espace particulier</Link>
      <p className="bm-eyebrow">Bamousso · La mère des RH</p>
      <h1 className="text-3xl font-bold text-text-primary">Créer mon compte personnel</h1>
      <label className="block">Prénom<input className={field} name="firstName" autoComplete="given-name" maxLength={100} required /></label>
      <label className="block">Nom<input className={field} name="lastName" autoComplete="family-name" maxLength={100} required /></label>
      <label className="block">E-mail<input className={field} name="email" type="email" autoComplete="email" maxLength={254} required /></label>
      <label className="block">Mot de passe (8 caractères minimum)<input className={field} name="password" type="password" autoComplete="new-password" minLength={8} maxLength={72} required /></label>
      {error && <p className="text-red-800" role="alert">{error}</p>}
      <p>Vous avez déjà un compte ? <Link to="/login" state={{ from: "/espace-personnel" }} className="underline">Se connecter</Link></p>
      <button className={button} disabled={busy}>{busy ? 'Création en cours…' : 'Créer mon compte'}</button>
    </form>
  </main></div>;
}
