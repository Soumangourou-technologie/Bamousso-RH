import { useEffect, useState, type PointerEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, BookOpen, BriefcaseBusiness, GraduationCap, MessageCircle, Store } from 'lucide-react';
import api from '../utils/api';
import './Landing.css';
import ExperienceHeader from '../components/ExperienceHeader';
import WelcomeVideo from '../components/WelcomeVideo';
import WovenLoom from '../components/WovenLoom';

const audiences = [
  {
    title: 'Particulier', image: '/bamousso/particulier.webp', path: '/particulier',
    description: 'Trouvez un emploi, déposez votre CV et suivez des formations à votre rythme.',
    action: 'Explorer mon espace',
  },
  {
    title: 'Entreprise', image: '/bamousso/entreprise.webp', path: '/entreprise',
    description: 'Gérez vos équipes, recrutez et trouvez des fournisseurs pour votre activité.',
    action: 'Découvrir les solutions',
  },
];

const shortcuts = [
  { title: 'Offres d’emploi', icon: BriefcaseBusiness, path: '/emploi' },
  { title: 'Annuaire Pro', icon: Store, path: '/annuaire-pro' },
  { title: 'Bamousso Académie', icon: GraduationCap, path: '/academie' },
];

const tutorials = [
  { id: '_9RB5Dp9qR4', title: 'Créer un compte collaborateur' },
  { id: 'eY4lkXjIKNs', title: 'Pointer son arrivée' },
  { id: 'hCf7WPoeRKY', title: 'Attribuer une tâche' },
];

const questions = [
  {
    title: 'À qui s’adresse Bamousso RH ?',
    answer: 'Aux entreprises qui souhaitent suivre les présences, les congés et le travail de leurs équipes, au bureau comme sur le terrain.',
  },
  {
    title: 'Comment prendre contact avec un fournisseur ?',
    answer: 'Recherchez un fournisseur dans l’Annuaire Pro, puis ouvrez sa fiche. Selon l’article, vous pouvez passer une commande ou demander un devis depuis votre compte entreprise.',
  },
  {
    title: 'Comment obtenir une attestation de formation ?',
    answer: 'Inscrivez-vous à une formation avec votre compte Bamousso, terminez ses leçons et réussissez le quiz final. Vous pourrez ensuite télécharger votre attestation nominative.',
  },
  {
    title: 'Puis-je inscrire mon équipe à une formation ?',
    answer: 'Oui. Depuis Bamousso Académie, un administrateur d’entreprise peut ouvrir « Former mon équipe », inscrire ses collaborateurs et suivre leur progression.',
  },
];

const contactFallback = '2250706045256';
const ribbon = ['Emploi', 'Bamousso Académie', 'Gestion RH', 'Annuaire Pro', 'Recrutement', 'Côte d’Ivoire'];

// Halo lumineux qui suit le pointeur sur les cartes (simple variable CSS, sans re-rendu React).
const followPointer = (event: PointerEvent<HTMLElement>) => {
  const box = event.currentTarget.getBoundingClientRect();
  event.currentTarget.style.setProperty('--mx', `${event.clientX - box.left}px`);
  event.currentTarget.style.setProperty('--my', `${event.clientY - box.top}px`);
};

export default function Landing() {
  const [contacts, setContacts] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    api.get<{ contacts?: string[] }>('/settings/public').then(({ data }) => {
      if (active) setContacts([...new Set((data.contacts ?? []).map(contact => contact.replace(/\D/g, '')).filter(Boolean))]);
    }).catch(() => { /* Le contact de secours reste disponible. */ });
    return () => { active = false; };
  }, []);

  const whatsapp = contacts.length ? contacts : [contactFallback];
  const welcomeVideo = import.meta.env.VITE_WELCOME_VIDEO_URL || '/bamousso/bamousso-accueil.mp4';
  return (
    <div className="bmh">
      <div className="bmh-progress" aria-hidden="true" />
      <a className="bmh-skip" href="#contenu">Aller au contenu</a>
      <ExperienceHeader />

      <main id="contenu">
        {welcomeVideo && <WelcomeVideo src={welcomeVideo} />}
        <section className="bmh-shell bmh-hero" aria-labelledby="bmh-title">
          {welcomeVideo ? <h2 id="bmh-title">Choisissez votre espace</h2> : <>
          <p className="bmh-kicker"><i /> L’héritage africain. L’élan de demain.</p>
          <h1 id="bmh-title">Les talents d’ici.<br className="bmh-desktop-break" /> Les ambitions de demain.</h1>
          <p className="bmh-hero-text">Bamousso, la mère des RH. Un même élan pour prendre soin de vos équipes, révéler vos talents et faire grandir votre activité.</p>
          </>}
          <div className="bmh-audiences">
            {audiences.map(({ title, image, path, description, action }, index) => (
              <article className="bmh-audience" key={path} onPointerMove={followPointer}>
                <span className="bmh-audience-index" aria-hidden="true">0{index + 1}</span>
                <img className="bmh-audience-photo" src={image} alt="" width={960} height={640} decoding="async" />
                <div className="bmh-audience-content">
                  <h2><Link to={path}>{title}<ArrowUpRight size={22} aria-hidden="true" /></Link></h2>
                  <p>{description}</p>
                  <Link className="bmh-button bmh-button-primary" to={path}>{action}<ArrowRight size={16} aria-hidden="true" /></Link>
                </div>
              </article>
            ))}
          </div>
        </section>

        <div className="bmh-ribbon" aria-hidden="true"><div>
          {[0, 1].map(copy => <span key={copy}>{ribbon.map(word => <b key={word}>{word}<i /></b>)}</span>)}
        </div></div>

        <section className="bmh-shell bmh-explore" id="features" aria-labelledby="bmh-explore-title">
          <h2 id="bmh-explore-title">Explorer Bamousso</h2>
          <ul className="bmh-shortcuts">
            {shortcuts.map(({ title, icon: Icon, path }) => (
              <li key={path}><Link to={path}><Icon size={19} aria-hidden="true" />{title}<ArrowUpRight size={16} aria-hidden="true" /></Link></li>
            ))}
          </ul>
        </section>

        <WovenLoom />

        <section className="bmh-shell bmh-section bmh-resources" id="faq" aria-labelledby="bmh-faq-title">
          <div id="tutorials">
            <p className="bmh-kicker"><i /> Prise en main</p>
            <h2>Les premiers gestes en vidéo</h2>
            <ul>{tutorials.map(video => <li key={video.id}><a href={`https://www.youtube.com/watch?v=${video.id}`} target="_blank" rel="noreferrer"><BookOpen size={17} aria-hidden="true" />{video.title}<ArrowUpRight size={16} aria-hidden="true" /></a></li>)}</ul>
          </div>
          <div>
            <p className="bmh-kicker"><i /> Aide</p>
            <h2 id="bmh-faq-title">Questions fréquentes</h2>
            {questions.map(({ title, answer }) => <details key={title}><summary>{title}</summary><p>{answer}</p></details>)}
          </div>
        </section>

        <section className="bmh-shell bmh-contact" id="contact" aria-labelledby="bmh-contact-title">
          <div><p className="bmh-kicker"><i /> Contact</p><h2 id="bmh-contact-title">Parlons de vos besoins</h2><p>Une question sur votre abonnement RH ou son paiement ? Écrivez-nous sur WhatsApp.</p></div>
          <div className="bmh-actions">{whatsapp.map((phone, index) => (
            <a key={phone} className="bmh-button bmh-button-primary" href={`https://wa.me/${phone}?text=${encodeURIComponent('Bonjour, je souhaite en savoir plus sur Bamousso RH.')}`} target="_blank" rel="noreferrer">
              <MessageCircle size={17} aria-hidden="true" />{whatsapp.length === 1 ? 'Écrire sur WhatsApp' : `Contact WhatsApp ${index + 1}`}
            </a>
          ))}</div>
        </section>
      </main>

      <footer className="bmh-footer"><div className="bmh-shell">
        <p><strong>Bamousso</strong> · Soumangourou Technologies</p>
        <p>© {new Date().getFullYear()} · Côte d’Ivoire</p>
      </div></footer>
    </div>
  );
}
