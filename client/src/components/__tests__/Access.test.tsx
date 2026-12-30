import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import ProtectedRoute from '../ProtectedRoute';
import DashboardRedirect from '../../pages/DashboardRedirect';
import Audience from '../../pages/Audience';
import Login from '../../pages/Login';
import { accountHome, loginDestination } from '../../utils/navigation';

const state = vi.hoisted(() => ({ user: null as null | { role: string }, company: null as null | { isLocked?: boolean; isActive?: boolean; subscriptionStatus?: string }, loading: false, login: vi.fn(), post: vi.fn() }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: state.user, company: state.company, isLoading: state.loading, login: state.login }) }));
vi.mock('../../context/ThemeContext', () => ({ useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }) }));
vi.mock('../../utils/api', () => ({ default: { post: state.post } }));
afterEach(() => { cleanup(); state.user = null; state.company = null; state.loading = false; vi.clearAllMocks(); });

function Destination() {
  const location = useLocation();
  return <p data-testid="destination">{location.pathname}{location.search} · {location.state?.from}</p>;
}

describe('Accès aux espaces', () => {
  it('conserve la destination protégée avant connexion', () => {
    render(<MemoryRouter initialEntries={['/espace-entreprise/recrutement?q=vente']}><Routes>
      <Route element={<ProtectedRoute allowedRoles={['COMPANY_ADMIN']} />}><Route path="/espace-entreprise/recrutement" element={<p>Recrutement</p>} /></Route>
      <Route path="/login" element={<Destination />} />
    </Routes></MemoryRouter>);
    expect(screen.getByTestId('destination').textContent).toContain('/login · /espace-entreprise/recrutement?q=vente');
  });
  it('ouvre le contenu entreprise pour un administrateur actif', () => {
    state.user = { role: 'COMPANY_ADMIN' }; state.company = { isActive: true };
    render(<MemoryRouter initialEntries={['/espace-entreprise']}><Routes><Route element={<ProtectedRoute allowedRoles={['COMPANY_ADMIN']} />}><Route path="/espace-entreprise" element={<p>Contenu entreprise</p>} /></Route></Routes></MemoryRouter>);
    expect(screen.getByText('Contenu entreprise')).toBeDefined();
  });
  it('maintient le verrouillage d’une entreprise impayée', () => {
    state.user = { role: 'COMPANY_ADMIN' }; state.company = { subscriptionStatus: 'PENDING' };
    render(<MemoryRouter initialEntries={['/espace-entreprise']}><Routes><Route element={<ProtectedRoute allowedRoles={['COMPANY_ADMIN']} />}><Route path="/espace-entreprise" element={<p>Contenu entreprise</p>} /></Route><Route path="/locked" element={<p>Paiement requis</p>} /></Routes></MemoryRouter>);
    expect(screen.getByText('Paiement requis')).toBeDefined();
  });
  it('redirige /dashboard vers l’espace personnel', () => {
    state.user = { role: 'PERSONAL' };
    render(<MemoryRouter initialEntries={['/dashboard']}><Routes><Route path="/dashboard" element={<DashboardRedirect />} /><Route path="/espace-personnel" element={<p>Espace candidat</p>} /></Routes></MemoryRouter>);
    expect(screen.getByText('Espace candidat')).toBeDefined();
  });
  it('ne donne pas accès aux modules RH à un particulier', () => {
    state.user = { role: 'PERSONAL' };
    render(<MemoryRouter initialEntries={['/dashboard/admin']}><Routes><Route element={<ProtectedRoute allowedRoles={['COMPANY_ADMIN']} />}><Route path="/dashboard/admin" element={<p>Données RH</p>} /></Route><Route path="/espace-personnel" element={<p>Espace candidat</p>} /></Routes></MemoryRouter>);
    expect(screen.queryByText('Données RH')).toBeNull();
    expect(screen.getByText('Espace candidat')).toBeDefined();
  });
  it.each(['personal', 'company'] as const)('présente les services %s avant inscription', kind => {
    render(<MemoryRouter><Audience kind={kind} /></MemoryRouter>);
    expect(screen.getByRole('heading', { level: 1 })).toBeDefined();
    expect(screen.getByRole('link', { name: /J’ai déjà un compte/ }).getAttribute('href')).toBe('/login');
    expect(screen.getByRole('link', { name: kind === 'personal' ? 'Créer mon compte personnel' : 'Créer mon compte entreprise' }).getAttribute('href')).toBe(kind === 'personal' ? '/register/personnel' : '/register/entreprise');
  });
  it('reprend le recrutement après une connexion réussie', async () => {
    state.post.mockResolvedValue({ data: { user: { role: 'COMPANY_ADMIN' }, company: { isActive: true } } });
    render(<MemoryRouter initialEntries={[{ pathname: '/login', state: { from: '/espace-entreprise/recrutement' } }]}><Routes><Route path="/login" element={<Login />} /><Route path="/espace-entreprise/recrutement" element={<p>Recrutement retrouvé</p>} /></Routes></MemoryRouter>);
    fireEvent.change(screen.getByLabelText('Adresse e-mail'), { target: { value: 'test@example.com' } });
    fireEvent.change(screen.getByLabelText('Mot de passe'), { target: { value: 'Test12345!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Se connecter' }));
    await waitFor(() => expect(screen.getByText('Recrutement retrouvé')).toBeDefined());
    expect(state.login).toHaveBeenCalled();
  });
});

describe('Destinations de connexion', () => {
  it.each(['https://example.com', '//example.com', '/\\example.com', '/login', '/register', '/not-found'])('refuse une destination externe ou non prévue : %s', path => {
    expect(loginDestination('PERSONAL', path)).toBe('/espace-personnel');
  });
  it('reprend une formation et conserve ses paramètres', () => expect(loginDestination('PERSONAL', '/academie?formation=vente')).toBe('/academie?formation=vente'));
  it('oriente le personnel RH vers son tableau de bord', () => expect(accountHome('RH')).toBe('/dashboard/hr'));
  it('écarte la destination entreprise pour un particulier', () => expect(loginDestination('PERSONAL', '/espace-entreprise')).toBe('/espace-personnel'));
});

describe('Découverte entreprise', () => {
  it.each(['/espace-entreprise', '/abonnement', '/remboursement'])('ouvre %s avant paiement', path => {
    state.user = { role: 'COMPANY_ADMIN' };
    state.company = { subscriptionStatus: 'DISCOVERY', isActive: true };
    render(<MemoryRouter initialEntries={[path]}><Routes>
      <Route element={<ProtectedRoute allowedRoles={['COMPANY_ADMIN']} />}>
        <Route path={path} element={<p>Espace accessible</p>} />
      </Route>
    </Routes></MemoryRouter>);
    expect(screen.getByText('Espace accessible')).toBeDefined();
  });
  it('oriente un accès direct au personnel vers les tarifs', () => {
    state.user = { role: 'COMPANY_ADMIN' };
    state.company = { subscriptionStatus: 'DISCOVERY', isActive: true };
    render(<MemoryRouter initialEntries={['/employees']}><Routes>
      <Route element={<ProtectedRoute />}><Route path="/employees" element={<p>Personnel</p>} /></Route>
      <Route path="/abonnement" element={<p>Tarifs</p>} />
    </Routes></MemoryRouter>);
    expect(screen.getByText('Tarifs')).toBeDefined();
    expect(screen.queryByText('Personnel')).toBeNull();
  });
});

it('annonce l’inscription gratuite et le paiement des outils sur la page entreprise', () => {
  render(<MemoryRouter><Audience kind="company" /></MemoryRouter>);
  expect(screen.getByText(/Créez gratuitement votre espace/).textContent).toContain('abonnement');
});
