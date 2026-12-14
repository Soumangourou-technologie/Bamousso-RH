import { useEffect, useRef, useState } from 'react';
import { Pause, Play, Volume2, VolumeX } from 'lucide-react';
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
    <img className="bm-welcome-poster" src="/bamousso/bamousso-accueil.webp" alt="" width="1248" height="704" />
    {!failed && <video ref={video} className="bm-welcome-film" src={src} poster="/bamousso/bamousso-accueil.webp"
      muted={muted} loop playsInline preload="auto" aria-hidden="true"
      onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
      onError={() => { setFailed(true); setPlaying(false); }} />}
    <div className="bm-welcome-shade" />
    <div className="bm-welcome-grain" aria-hidden="true" />
    <div className="bm-shell bm-welcome-content">
      <p className="bm-welcome-eyebrow" aria-hidden="true"><i />Côte d’Ivoire · Plateforme RH</p>
      <h1 id="welcome-title">Bienvenue sur Bamousso<span>La mère des RH.</span></h1>
      <p className="bm-welcome-copy">Emploi, formation et gestion d’entreprise.</p>
      <a className="bm-welcome-cue" href="#bmh-title"><span>Choisir mon espace</span><i aria-hidden="true" /></a>
    </div>
    <div className="bm-welcome-selvage" aria-hidden="true" />
    {!failed && <div className="bm-welcome-controls" aria-label="Commandes de la vidéo d’accueil">
      <button type="button" onClick={toggleSound} aria-label={muted ? 'Activer le son' : 'Couper le son'} aria-pressed={!muted}>
        {muted ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}<span>{muted ? 'Activer le son' : 'Couper le son'}</span>
      </button>
      <button type="button" onClick={togglePlayback} aria-pressed={playing} aria-label={playing ? 'Mettre la vidéo en pause' : 'Lire la vidéo'}>
        {playing ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
      </button>
    </div>}
  </section>;
}
