import { Link } from 'react-router-dom';
import { ArrowRight, BriefcaseBusiness, GraduationCap, FileText, Users, Store, BarChart3 } from 'lucide-react';
import ExperienceHeader from '../components/ExperienceHeader';
import { useAuth } from '../context/AuthContext';
import { accountHome } from '../utils/navigation';

export default function Audience({ kind }: { kind: 'personal' | 'company' }) {
  const personal = kind === 'personal';
  const { user } = useAuth();
  const workspace = personal ? '/espace-personnel' : '/espace-entreprise';
  const matchingAccount = user?.role === (personal ? 'PERSONAL' : 'COMPANY_ADMIN');
  const services = personal ? [
    { icon: BriefcaseBusiness, title: 'Trouvez votre prochaine opportunité', description: 'Consultez les offres publiées par les entreprises et candidatez par e-mail.', path: '/emploi', action: 'Voir les offres' },
    { icon: FileText, title: 'Faites découvrir votre profil', description: 'Déposez votre CV et choisissez de le rendre visible aux recruteurs depuis votre espace personnel.', path: workspace, action: 'Gérer mon CV' },
    { icon: GraduationCap, title: 'Apprenez, à votre rythme', description: 'Explorez les formations de Bamousso Académie et développez vos compétences.', path: '/academie', action: 'Découvrir Bamousso Académie' },
  ] : [
    { icon: Users, title: 'Prenez soin de vos équipes', description: 'Centralisez les présences, les congés, les documents et la gestion RH.', path: '/dashboard/admin', action: 'Accéder à la gestion RH' },
    { icon: BriefcaseBusiness, title: 'Rencontrez vos futurs talents', description: 'Publiez vos offres et recherchez les candidats qui partagent leur CV.', path: '/espace-entreprise/recrutement', action: 'Ouvrir le recrutement' },
    { icon: Store, title: 'Développez votre activité', description: 'Trouvez des prestataires et référencez votre entreprise dans l’Annuaire Pro.', path: '/annuaire-pro', action: 'Explorer l’annuaire' },
    { icon: GraduationCap, title: 'Faites grandir votre équipe', description: 'Inscrivez vos collaborateurs aux formations et suivez leur progression.', path: '/academie/equipe', action: 'Former mon équipe' },
    { icon: BarChart3, title: 'Gardez une vue d’ensemble', description: 'Retrouvez vos outils de gestion, de vente et de suivi dans votre espace entreprise.', path: workspace, action: 'Ouvrir mon espace' },
  ];
  return <div className="bm-experience"><ExperienceHeader /><main className="bm-shell bm-audience-page">
    <p className="bm-eyebrow">{personal ? 'Votre avenir commence ici' : 'Votre entreprise, bien entourée'}</p>
    <div className="bm-audience-intro"><div>
      <h1>{personal ? 'Un nouvel élan pour vos ambitions.' : 'Les talents font grandir les entreprises.'}</h1>
      <p>{personal ? 'Emploi, CV et formation : retrouvez les outils pour avancer, dans un espace pensé pour vous.' : 'RH, recrutement, formation et réseau professionnel : réunissez les outils dont votre activité a besoin.'}</p>
      <div className="bm-actions">
        <Link className="bm-button bm-button-gold" to={matchingAccount ? workspace : user ? accountHome(user.role) : personal ? '/register/personnel' : '/register/entreprise'}>{matchingAccount ? 'Accéder à mon espace' : user ? 'Retrouver mon espace' : personal ? 'Créer mon compte personnel' : 'Créer mon compte entreprise'}<ArrowRight size={17} /></Link>
        {!user && <Link className="bm-button bm-button-outline" to="/login" state={{ from: workspace }}>J’ai déjà un compte</Link>}
      </div>
      {!personal && <p><Link className="bm-text-link" to="/fonctionnalites">Voir toutes les fonctionnalités<ArrowRight size={16} /></Link></p>}
      {!personal && <p className="bm-note">Créez gratuitement votre espace et explorez les exemples. Un abonnement est nécessaire pour utiliser les outils avec vos données.</p>}
    </div><img src={`/bamousso/${personal ? 'particulier' : 'entreprise'}.webp`} alt={personal ? 'Professionnelle africaine' : 'Équipe au travail'} width="960" height="640" /></div>
    <section className="bm-services" aria-label={personal ? 'Services aux particuliers' : 'Services aux entreprises'}>
      {services.map(({ icon: Icon, title, description, path, action }) => <article className="bm-service" key={path}><span className="bm-service-icon"><Icon size={23} /></span><h2>{title}</h2><p>{description}</p><Link to={path} className="bm-text-link">{action}<ArrowRight size={16} /></Link></article>)}
    </section>
    <p className="bm-note">Les services publics sont consultables directement. Votre compte donne accès à vos informations et outils personnels.</p>
  </main></div>;
}
