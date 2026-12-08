import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import './WelcomeVideo.css';

export default function WelcomeVideo({ src }: { src: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => {
      if (motion.matches) element.pause();
      else void element.play().catch(() => setPlaying(false));
    };
    update();
    motion.addEventListener('change', update);
    return () => { motion.removeEventListener('change', update); element.pause(); };
  }, [src]);

  const togglePlayback = () => {
    const element = video.current;
    if (!element) return;
    if (!element.paused) element.pause();
    else void element.play().catch(() => setPlaying(false));
  };

  const toggleSound = () => {
    const element = video.current;
    if (!element) return;
    const nextMuted = !element.muted;
    element.muted = nextMuted;
    setMuted(nextMuted);
    // Hear the complete welcome when sound is enabled, even midway through the loop.
    if (!nextMuted) {
      element.currentTime = 0;
      void element.play().catch(() => setPlaying(false));
    }
  };

  return <section className="bm-welcome" aria-labelledby="welcome-title">
    <img className="bm-welcome-poster" src="/bamousso/entreprise.webp" alt="" width="960" height="640" />
    {!failed && <video ref={video} className="bm-welcome-film" src={src} poster="/bamousso/entreprise.webp"
      muted={muted} loop playsInline preload="metadata" aria-hidden="true"
      onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
      onError={() => { setFailed(true); setPlaying(false); }} />}
    <div className="bm-welcome-shade" />
    <div className="bm-shell bm-welcome-content">
      <p className="bm-welcome-eyebrow">L’héritage africain. L’élan de demain.</p>
      <h1 id="welcome-title">Bienvenue sur Bamousso.<br /><span>La mère des RH.</span></h1>
      <p className="bm-welcome-copy">Particuliers ou entreprises, révélons vos talents et faisons grandir vos activités.</p>
      <div className="bm-actions">
        <Link className="bm-button bm-button-gold" to="/particulier">Je suis un particulier<ArrowRight size={18} aria-hidden="true" /></Link>
        <Link className="bm-button bm-welcome-company" to="/entreprise">Je suis une entreprise<ArrowRight size={18} aria-hidden="true" /></Link>
      </div>
    </div>
    {!failed && <div className="bm-welcome-controls" aria-label="Commandes de la vidéo d’accueil">
      <button type="button" onClick={toggleSound} aria-label={muted ? 'Activer le son' : 'Couper le son'} aria-pressed={!muted}>
        {muted ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}<span>{muted ? 'Activer le son' : 'Couper le son'}</span>
      </button>
      <button type="button" onClick={togglePlayback} aria-label={playing ? 'Mettre la vidéo en pause' : 'Lire la vidéo'}>
        {playing ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
      </button>
    </div>}
  </section>;
}
