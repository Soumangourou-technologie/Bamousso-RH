import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Users, CalendarCheck, Calculator, MapPin, GraduationCap, BriefcaseBusiness, LockKeyhole } from 'lucide-react';
import { PRICING_PLANS } from '@shared/pricing';
import { useAuth } from '../context/AuthContext';
import Brand from '../components/Brand';
import Upgrade from './Upgrade';

export const action = 'inline-flex items-center justify-center gap-2 rounded-xl bg-brand-900 px-5 py-3 font-bold text-white disabled:opacity-60';
export const surface = 'rounded-2xl border border-surface-border bg-surface-panel p-5 space-y-3';
export const field = 'mt-2 block w-full rounded-xl border border-surface-border bg-surface-tonal p-3 text-text-primary';

export function BillingFrame({children}: {children: ReactNode}) {
  const { logout, company } = useAuth();
  const locked = company?.isLocked || company?.isActive === false;
  return <div className="bm-experience min-h-screen bg-surface-base text-text-primary">
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <Brand compact />
        <button className="text-sm underline" onClick={logout}>Se déconnecter</button>
      </header>
      <nav className="flex flex-wrap gap-x-4 gap-y-1 border-b border-surface-border pb-2 text-sm font-semibold" aria-label="Gestion du compte">
        <Link to={locked ? '/locked' : '/espace-entreprise'}>Mon espace</Link>
        {!locked && <Link to="/abonnement">Abonnement</Link>}
        <Link to="/remboursement">Demande de remboursement</Link>
      </nav>
      {children}
    </main>
  </div>;
}

export function SubscriptionPage() {
  return <BillingFrame><Upgrade /></BillingFrame>;
}

const tools = [
  { title: 'Personnel', icon: Users, sample: 'Awa Koné · Responsable de salle', task: 'Ajouter un employé' },
  { title: 'Pointage', icon: CalendarCheck, sample: 'Équipe du matin · 7 présents sur 8', task: 'Enregistrer un pointage' },
  { title: 'Suivi terrain', icon: MapPin, sample: 'Bouaké · 3 visites prévues', task: 'Planifier une visite' },
  { title: 'Comptabilité', icon: Calculator, sample: 'Facture 024 · 85 000 FCFA encaissés', task: 'Créer une facture' },
  { title: 'Recrutement', icon: BriefcaseBusiness, sample: 'Vendeur · 6 candidatures', task: 'Publier une offre' },
  { title: 'Bamousso Académie', icon: GraduationCap, sample: 'Vente terrain · 3 participants', task: 'Former mon équipe' },
];

export function Discovery() {
  const { company } = useAuth();
  const [selected, setSelected] = useState('');
  const plan = PRICING_PLANS[company?.plan || 'FITINI'];
  return <BillingFrame>
    <section className="space-y-3 rounded-3xl bg-brand-900 p-6 text-white">
      <p className="text-xs font-bold uppercase tracking-widest text-amber-200">Mode découverte · gratuit</p>
      <h1 className="break-words text-3xl font-bold text-white">{company?.name}</h1>
      <p>Votre compte est prêt. Explorez les exemples, puis activez un abonnement pour travailler avec vos données.</p>
      <p className="font-semibold">{plan.name} · {plan.priceMonthly.toLocaleString('fr-FR')} FCFA / mois · {plan.employeeRange}</p>
      <Link to="/abonnement" className="inline-block rounded-xl bg-white px-4 py-3 font-bold text-brand-900">Voir les formules</Link>
    </section>
    <div><h2 className="text-xl font-bold">Aperçu de vos outils</h2><p>Exemples fictifs · aucune donnée enregistrée</p></div>
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {tools.map(({ title, icon: Icon, sample, task }) => <section key={title} className={surface}>
        <h3 className="flex items-center gap-2 text-lg font-bold"><Icon size={21} />{title}</h3>
        <p className="text-sm">{sample}</p>
        <button onClick={() => setSelected(title)} aria-expanded={selected === title}
          className="flex items-center gap-2 text-left font-semibold text-brand-primary"><LockKeyhole size={16} />{task}</button>
        {selected === title && <div role="status" className="space-y-3 border-t border-surface-border pt-3">
          <p>Un abonnement est nécessaire pour cette action.</p>
          <p className="text-sm font-semibold">{plan.name} · {plan.priceMonthly.toLocaleString('fr-FR')} FCFA / mois</p>
          <Link to="/payment" className={action} state={{
            companyId: company?.id, companyName: company?.name, billingCycle: 'MONTHLY',
            plan: { id: plan.id, name: plan.name, finalPrice: plan.priceMonthly },
          }}>Activer mon abonnement</Link>
          <Link className="block text-sm underline" to="/abonnement">Comparer les formules</Link>
          <button className="block text-sm underline" onClick={() => setSelected('')}>Continuer la découverte</button>
        </div>}
      </section>)}
    </div>
  </BillingFrame>;
}
