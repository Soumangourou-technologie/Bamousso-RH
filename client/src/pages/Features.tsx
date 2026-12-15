import { Link } from 'react-router-dom';
import {
  ArrowRight, Users, Clock, MapPin, CalendarClock, Plane, Wallet, FolderOpen, ListChecks, MessagesSquare,
  Scale, Truck, ShoppingCart, Calculator, BarChart3, BriefcaseBusiness, GraduationCap, Store, LifeBuoy,
} from 'lucide-react';
import ExperienceHeader from '../components/ExperienceHeader';
import { useAuth } from '../context/AuthContext';
import { accountHome } from '../utils/navigation';

/** Grands modules de Bamousso RH, présentés aux clients. */
export const FEATURE_MODULES = [
  { icon: Users, title: 'Gestion du personnel' },
  { icon: Clock, title: 'Pointage et présence' },
  { icon: MapPin, title: 'Géolocalisation' },
  { icon: CalendarClock, title: 'Horaires de travail' },
  { icon: Plane, title: 'Congés et absences' },
  { icon: Wallet, title: 'Paie et salaires' },
  { icon: FolderOpen, title: 'Documents professionnels' },
  { icon: ListChecks, title: 'Gestion des tâches' },
  { icon: MessagesSquare, title: 'Communication interne' },
  { icon: Scale, title: 'Suivi disciplinaire' },
  { icon: Truck, title: 'Prospection commerciale et livraisons' },
  { icon: ShoppingCart, title: 'Ventes, facturation et stock' },
  { icon: Calculator, title: 'Comptabilité et notes de frais' },
  { icon: BarChart3, title: 'Tableaux de bord et statistiques RH' },
  { icon: BriefcaseBusiness, title: 'Recrutement et CV' },
  { icon: GraduationCap, title: 'Formation — Bamousso Académie' },
  { icon: Store, title: 'Annuaire professionnel et fournisseurs' },
  { icon: LifeBuoy, title: 'Administration et assistance' },
];

export default function Features() {
  const { user } = useAuth();
  const start = user ? accountHome(user.role) : '/register/entreprise';
  return <div className="bm-experience"><ExperienceHeader /><main className="bm-shell bm-audience-page">
    <p className="bm-eyebrow">Toutes les fonctionnalités</p>
    <div className="bm-features-intro">
      <h1>Tout ce que Bamousso RH fait pour votre entreprise.</h1>
      <p>Vos outils réunis dans une seule application, sur ordinateur, téléphone et tablette.</p>
    </div>
    <ol className="bm-features-grid" aria-label="Fonctionnalités">
      {FEATURE_MODULES.map(({ icon: Icon, title }, index) => <li className="bm-feature" key={title}>
        <span className="bm-service-icon"><Icon size={22} aria-hidden="true" /></span>
        <h2><span className="bm-feature-number">{index + 1}.</span> {title}</h2>
      </li>)}
    </ol>
    <div className="bm-actions">
      <Link className="bm-button bm-button-gold" to={start}>{user ? 'Accéder à mon espace' : 'Créer mon compte entreprise'}<ArrowRight size={17} /></Link>
      <Link className="bm-button bm-button-outline" to="/entreprise">Découvrir l’offre entreprise</Link>
    </div>
    <p className="bm-note">L’accès à chaque module dépend du rôle de l’utilisateur dans l’entreprise et de la formule souscrite.</p>
  </main></div>;
}
