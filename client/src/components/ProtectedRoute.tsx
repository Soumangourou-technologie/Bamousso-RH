import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

interface ProtectedRouteProps {
  allowedRoles?: string[];
  allowedPermissions?: string[];
  allowPersonal?: boolean;
}

const ProtectedRoute = ({ allowedRoles, allowedPermissions, allowPersonal }: ProtectedRouteProps) => {
  const { user, company, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-base">
        <div className="w-8 h-8 border-4 border-orange-500 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname + location.search + location.hash }} replace />;
  }

  if (user.role === "PERSONAL" && !allowPersonal) return <Navigate to="/espace-personnel" replace />;

  if (allowedRoles || allowedPermissions) {
    const hasRole = allowedRoles ? allowedRoles.includes(user.role) : false;
    const hasPermission = allowedPermissions && user.permissions ? allowedPermissions.some(p => user.permissions.includes(p)) : false;
    
    if (!hasRole && !hasPermission) {
      return <Navigate to="/unauthorized" replace />;
    }
  }

  // Sécurité renforcée : Si l'entreprise n'est pas activée ou est verrouillée (sauf SUPER_ADMIN)
  if (user.role !== 'SUPER_ADMIN' && company) {
    const owner = user.role === 'COMPANY_ADMIN';
    const expired = !!company.subscriptionEndsAt && Date.parse(company.subscriptionEndsAt) <= Date.now();
    if (owner && location.pathname === '/remboursement' && company.subscriptionStatus === 'SUSPENDED') return <Outlet />;
    if (company.subscriptionStatus === 'DISCOVERY' && company.isActive !== false && !company.isLocked) {
      if (!owner) return location.pathname === '/locked' ? <Outlet /> : <Navigate to="/locked" replace />;
      if (!['/espace-entreprise', '/abonnement', '/remboursement'].includes(location.pathname)) {
        return <Navigate to={location.pathname === '/dashboard' ? '/espace-entreprise' : '/abonnement'} replace />;
      }
    }
    const isInactiveOrLocked = expired || company.subscriptionStatus === 'SUSPENDED' || company.isActive === false || company.isLocked === true || company.subscriptionStatus === 'PENDING';
    const allowedUnpaidPaths = ['/locked', '/payment', '/payment-success', '/payment-cancelled'];

    if (isInactiveOrLocked && !allowedUnpaidPaths.includes(location.pathname)) {
      return <Navigate to="/locked" replace />;
    }
  }

  return <Outlet />;
};

export default ProtectedRoute;
