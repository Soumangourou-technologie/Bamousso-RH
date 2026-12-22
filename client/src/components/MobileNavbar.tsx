import { Link, useLocation } from 'react-router-dom';
import { LayoutDashboard, Clock, Calendar, FileText, Menu, Building2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface MobileNavbarProps {
  onMenuClick: () => void;
}

const MobileNavbar = ({ onMenuClick }: MobileNavbarProps) => {
  const location = useLocation();
  const { user } = useAuth();

  if (!user) return null;

  const dashboardPath =
    user.role === 'SUPER_ADMIN'
      ? '/dashboard/super-admin'
      : user.role === 'COMPANY_ADMIN'
        ? '/dashboard/admin'
        : user.role === 'HR_MANAGER' || user.role === 'COMMERCIAL'
          ? '/dashboard/hr'
          : '/dashboard/employee';

  const navItems = user.role === 'SUPER_ADMIN' 
    ? [
        { icon: LayoutDashboard, label: 'Accueil', path: '/dashboard/super-admin' },
        { icon: Building2, label: 'Entreprises', path: '/dashboard/super-admin#companies' },
        { icon: FileText, label: 'Factures', path: '/dashboard/super-admin#payments' },
      ]
    : [
        { icon: LayoutDashboard, label: 'Accueil', path: dashboardPath },
        { icon: Clock, label: 'Pointage', path: '/attendance' },
        { icon: Calendar, label: 'Congés', path: '/leaves' },
        { icon: FileText, label: 'Doc', path: '/documents' },
      ];

  return (
    <nav aria-label="Navigation principale" className="md:hidden fixed left-3 right-3 z-50 rounded-[1.75rem] overflow-hidden border border-surface-border bg-surface-panel shadow-[0_12px_40px_-12px_rgba(0,0,0,0.45)]"
      style={{ bottom: 'calc(12px + env(safe-area-inset-bottom, 0px))' }}>
      <div className="flex items-center justify-around h-[4.5rem] px-1.5">
        {navItems.map((item) => {
          const isActive = location.pathname === item.path || (item.path.startsWith('/dashboard') && location.pathname.startsWith('/dashboard'));
          return (
            <Link
              key={item.path}
              to={item.path}
              aria-current={isActive ? 'page' : undefined}
              className={`flex flex-col items-center justify-center flex-1 h-full gap-1 transition-colors ${
                isActive ? 'text-brand-primary' : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              <item.icon className={`w-6 h-6 ${isActive ? 'fill-brand-primary/10' : ''}`} />
              <span className="text-[10px] font-black uppercase tracking-widest">{item.label}</span>
              {isActive && <div className="w-1 h-1 rounded-full bg-brand-primary shadow-[0_0_8px_rgba(255,87,34,0.8)]" />}
            </Link>
          );
        })}
        <button
          onClick={onMenuClick}
          aria-label="Ouvrir le menu"
          className="flex flex-col items-center justify-center flex-1 h-[calc(100%-12px)] gap-1 text-text-primary bg-brand-primary/10 rounded-2xl mx-1"
        >
          <Menu className="w-6 h-6 text-brand-primary" />
          <span className="text-[10px] font-black uppercase tracking-widest">Menu</span>
        </button>
      </div>
    </nav>
  );
};

export default MobileNavbar;
