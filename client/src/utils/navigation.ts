export function accountHome(role?: string) {
  if (role === 'PERSONAL') return '/espace-personnel';
  if (role === 'COMPANY_ADMIN') return '/espace-entreprise';
  if (role === 'SUPER_ADMIN') return '/dashboard/super-admin';
  if (['HR_MANAGER', 'HR_ASSISTANT', 'RH'].includes(role ?? '')) return '/dashboard/hr';
  return '/dashboard/employee';
}

// Only local, known destinations can be resumed after signing in.
export function loginDestination(role: string, from?: unknown) {
  if (typeof from !== 'string' || !from.startsWith('/') || from.startsWith('//') || /[\\\r\n]/.test(from)) return accountHome(role);
  const pathname = from.split(/[?#]/)[0];
  const publicDestinations = ['/academie', '/annuaire-pro', '/emploi'];
  if (publicDestinations.includes(pathname)) return from;
  if (role === 'PERSONAL') return pathname === '/espace-personnel' ? from : accountHome(role);
  if (pathname === '/espace-personnel') return accountHome(role);
  const protectedDestinations = ['/remboursement', '/abonnement', '/dashboard', '/employees', '/departments', '/leaves', '/attendance', '/documents', '/announcements', '/settings', '/tasks', '/messaging', '/salaries', '/accounting', '/analytics', '/conflicts', '/suggestions', '/explanations', '/work-schedules', '/support', '/roles', '/upgrade-plan', '/client-registration', '/client-registrations', '/espace-entreprise', '/sales', '/missions', '/academie/equipe', '/academie/gestion', '/annuaire-pro/ma-fiche', '/annuaire-pro/cotations', '/annuaire-pro/commandes'];
  return protectedDestinations.some(path => pathname === path || pathname.startsWith(`${path}/`)) ? from : accountHome(role);
}
