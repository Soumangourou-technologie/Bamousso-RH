import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Download, Share, X } from 'lucide-react';
import { useInstallApp } from '../utils/installApp';

type Props = {
  /** « header » : bouton compact du bandeau ; « card » : encart détaillé (page de connexion). */
  variant?: 'header' | 'card';
};

/**
 * Bouton « Installer l'application ».
 * Ouvre la fenêtre d'installation du navigateur quand elle existe (Android, Chrome, Edge),
 * sinon une marche à suivre adaptée à l'appareil (iPhone/iPad, Android, ordinateur).
 * Masqué quand Bamousso est déjà ouvert comme application.
 */
export default function InstallAppButton({ variant = 'header' }: Props) {
  const { platform, inAppBrowser, installed, canPromptInstall, promptInstall } = useInstallApp();
  const [guideOpen, setGuideOpen] = useState(false);

  if (installed) return null;

  async function install() {
    if (canPromptInstall && !inAppBrowser) {
      await promptInstall();
      return;
    }
    setGuideOpen(true);
  }

  const label = platform === 'desktop' ? 'Installer l’application' : 'Installer l’app';
  return <>
    {variant === 'header' ? (
      <button type="button" className="bm-button bm-button-gold" onClick={() => void install()}>
        <Download size={15} aria-hidden="true" />{label}
      </button>
    ) : (
      <div className="bm-install-card">
        <div>
          <strong>Bamousso sur votre téléphone</strong>
          <p>Installez l’application pour l’ouvrir en un geste, comme une application classique.</p>
        </div>
        <button type="button" className="bm-button bm-button-gold" onClick={() => void install()}>
          <Download size={16} aria-hidden="true" />Installer l’application
        </button>
      </div>
    )}
    {guideOpen && <InstallGuide platform={platform} inAppBrowser={inAppBrowser} canPromptInstall={canPromptInstall}
      onInstall={() => { setGuideOpen(false); void promptInstall(); }} onClose={() => setGuideOpen(false)} />}
  </>;
}

function InstallGuide({ platform, inAppBrowser, canPromptInstall, onInstall, onClose }: {
  platform: 'ios' | 'android' | 'desktop';
  inAppBrowser: boolean;
  canPromptInstall: boolean;
  onInstall: () => void;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [onClose]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopied(true);
    } catch { /* le lien reste affiché à l'écran */ }
  }

  let title = 'Installer Bamousso';
  let steps: ReactNode[] = [];
  if (inAppBrowser) {
    title = 'Ouvrez Bamousso dans votre navigateur';
    steps = [
      <>Touchez le menu <b>⋮</b> ou <b>…</b> en haut de l’écran.</>,
      <>Choisissez <b>Ouvrir dans le navigateur</b> (ou « Ouvrir dans Chrome », « Ouvrir dans Safari »).</>,
      <>Sur Bamousso, touchez de nouveau <b>Installer l’application</b>.</>,
    ];
  } else if (platform === 'ios') {
    title = 'Installer sur iPhone ou iPad';
    steps = [
      <>Touchez le bouton <b>Partager</b> <Share size={15} aria-label="(carré avec une flèche vers le haut)" className="inline align-text-bottom" /> en bas de Safari (en haut sur iPad).</>,
      <>Faites défiler et touchez <b>Sur l’écran d’accueil</b>.</>,
      <>Touchez <b>Ajouter</b> en haut à droite. L’icône Bamousso apparaît sur votre écran d’accueil.</>,
    ];
  } else if (platform === 'android') {
    title = 'Installer sur Android';
    steps = [
      <>Ouvrez bamousso.com dans <b>Chrome</b>.</>,
      <>Touchez le menu <b>⋮</b> en haut à droite.</>,
      <>Touchez <b>Installer l’application</b> (ou <b>Ajouter à l’écran d’accueil</b>), puis <b>Installer</b>.</>,
    ];
  } else {
    title = 'Installer sur votre téléphone';
    steps = [
      <>Sur votre téléphone ou votre tablette, ouvrez <b>bamousso.com</b>.</>,
      <>Touchez le bouton <b>Installer l’app</b> en haut de la page.</>,
      <>Suivez les indications : l’icône Bamousso apparaît sur votre écran d’accueil.</>,
    ];
  }

  // Rendu au niveau de la page : un parent animé (carte inclinée de la connexion) décalerait la fenêtre.
  return createPortal(
    <div className="bm-install-backdrop" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="install-guide-title" className="bm-install-dialog" onClick={event => event.stopPropagation()}>
        <button type="button" className="bm-install-close" onClick={onClose} aria-label="Fermer"><X size={18} aria-hidden="true" /></button>
        <h2 id="install-guide-title">{title}</h2>
        <ol>{steps.map((step, index) => <li key={index}>{step}</li>)}</ol>
        {inAppBrowser && (
          <button type="button" className="bm-button bm-button-outline" onClick={() => void copyLink()}>
            {copied ? 'Lien copié ✓' : 'Copier le lien du site'}
          </button>
        )}
        {platform === 'desktop' && canPromptInstall && !inAppBrowser && (
          <p className="bm-install-note">
            Vous pouvez aussi l’installer sur cet ordinateur :{' '}
            <button type="button" className="bm-install-link" onClick={onInstall}>installer ici</button>.
          </p>
        )}
        <p className="bm-install-note">L’application est gratuite, ne prend presque pas de place et se met à jour toute seule.</p>
      </div>
    </div>,
    document.body,
  );
}
