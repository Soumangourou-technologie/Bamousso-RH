import { Link } from 'react-router-dom';
import '../design-system/experience.css';

export default function Brand({ compact = false }: { compact?: boolean }) {
  return <Link to="/" className={`bm-brand${compact ? ' bm-brand-compact' : ''}`} aria-label="Bamousso, la mère des RH — accueil">
    <img src="/bamousso/logo-mere-rh.png" alt="" width="52" height="52" />
    <span><strong>Bamousso<span>.</span></strong><small>La mère des RH</small></span>
  </Link>;
}
