import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import CertificateVerification from '../../pages/CertificateVerification';

const state = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: null, company: null, isLoading: false }) }));
vi.mock('../../context/ThemeContext', () => ({ useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }) }));
vi.mock('../../utils/api', () => ({ default: { get: state.get }, API_URL: '' }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const open = (path: string) => render(<MemoryRouter initialEntries={[path]}><Routes>
  <Route path="/certificat" element={<CertificateVerification />} />
  <Route path="/certificat/:code" element={<CertificateVerification />} />
</Routes></MemoryRouter>);

describe('Vérification d’un certificat', () => {
  it('affiche le titulaire d’un certificat authentique', async () => {
    state.get.mockResolvedValue({ data: { valid: true, holder: 'Awa Koné', courseTitle: 'Prospection commerciale', issuedAt: '2026-12-01T10:00:00.000Z', code: 'BAM-XCTP-BHFM-SRFV' } });
    open('/certificat/BAM-XCTP-BHFM-SRFV');
    expect(await screen.findByText('✓ Certificat authentique')).toBeDefined();
    expect(screen.getByText('Awa Koné')).toBeDefined();
    expect(screen.getByText('Prospection commerciale')).toBeDefined();
    expect(state.get).toHaveBeenCalledWith('/academy/certificates/verify/BAM-XCTP-BHFM-SRFV');
  });

  it('signale un numéro inconnu', async () => {
    state.get.mockRejectedValue(Object.assign(new Error('introuvable'), { isAxiosError: true, response: { status: 404 } }));
    open('/certificat/BAM-AAAA-BBBB-CCCC');
    expect(await screen.findByText(/Aucun certificat ne correspond à ce numéro/)).toBeDefined();
  });

  it('vérifie le numéro saisi dans le formulaire', async () => {
    state.get.mockResolvedValue({ data: { valid: true, holder: 'Awa Koné', courseTitle: 'Prospection commerciale', issuedAt: '2026-12-01T10:00:00.000Z', code: 'BAM-XCTP-BHFM-SRFV' } });
    open('/certificat');
    expect(state.get).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Numéro du certificat'), { target: { value: 'bam-xctp-bhfm-srfv' } });
    fireEvent.click(screen.getByRole('button', { name: 'Vérifier' }));
    await waitFor(() => expect(state.get).toHaveBeenCalledWith('/academy/certificates/verify/bam-xctp-bhfm-srfv'));
    expect(await screen.findByText('✓ Certificat authentique')).toBeDefined();
  });
});
