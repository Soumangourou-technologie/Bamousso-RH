import { Link, NavLink } from 'react-router-dom';
import { Moon, Sun, ArrowUpRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { accountHome } from '../utils/navigation';
import Brand from './Brand';
import InstallAppButton from './InstallAppButton';

export default function ExperienceHeader() {
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  return <header className="bm-header"><div className="bm-shell bm-nav">
    <Brand />
    <nav className="bm-navigation" aria-label="Navigation principale">
      <NavLink to="/particulier">Particulier</NavLink>
      <NavLink to="/entreprise">Entreprise</NavLink>
      <NavLink to="/fonctionnalites">Fonctionnalités</NavLink>
      <NavLink to="/academie">Bamousso Académie</NavLink>
      <NavLink to="/annuaire-pro">Annuaire Pro</NavLink>
    </nav>
    <div className="bm-nav-actions">
      <InstallAppButton />
      <button type="button" className="bm-theme" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Activer le thème clair' : 'Activer le thème sombre'}>{theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}</button>
      <Link className="bm-button bm-button-dark" to={user ? accountHome(user.role) : '/login'}>{user ? 'Mon espace' : 'Connexion'}<ArrowUpRight size={15} aria-hidden="true" /></Link>
    </div>
  </div></header>;
}
