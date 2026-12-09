import { Navigate } from 'react-router-dom';
import { accountHome } from '../utils/navigation';
import { useAuth } from '../context/AuthContext';

const DashboardRedirect = () => {
  const { user } = useAuth();

  if (!user) return <Navigate to="/login" replace />;

  return <Navigate to={accountHome(user.role)} replace />;
};

export default DashboardRedirect;

