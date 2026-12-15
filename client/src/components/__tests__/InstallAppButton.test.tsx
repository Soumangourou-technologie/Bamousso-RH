import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import InstallAppButton from '../InstallAppButton';
import { detectPlatform, isInAppBrowser } from '../../utils/installApp';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-A146B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const FACEBOOK = `${ANDROID} [FBAN/EMA;FBLC/fr_FR;FBAV/400.0.0.0;]`;
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function useAgent(userAgent: string, maxTouchPoints = 0) {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
  Object.defineProperty(navigator, 'maxTouchPoints', { value: maxTouchPoints, configurable: true });
}

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('détection de l’appareil', () => {
  it('reconnaît iPhone, iPad, Android et ordinateur', () => {
    expect(detectPlatform(IPHONE, 5)).toBe('ios');
    expect(detectPlatform(IPAD, 5)).toBe('ios');
    expect(detectPlatform(IPAD, 0)).toBe('desktop'); // un vrai Mac n'est pas tactile
    expect(detectPlatform(ANDROID, 5)).toBe('android');
    expect(detectPlatform(WINDOWS, 0)).toBe('desktop');
  });

  it('repère les navigateurs intégrés où l’installation est impossible', () => {
    expect(isInAppBrowser(FACEBOOK)).toBe(true);
    expect(isInAppBrowser(ANDROID)).toBe(false);
  });
});

describe('bouton « Installer l’application »', () => {
  it('explique la marche à suivre sur iPhone', () => {
    useAgent(IPHONE, 5);
    render(<InstallAppButton />);
    fireEvent.click(screen.getByRole('button', { name: /Installer l’app/ }));
    expect(screen.getByRole('dialog', { name: 'Installer sur iPhone ou iPad' })).toBeDefined();
    expect(screen.getByText('Sur l’écran d’accueil')).toBeDefined();
  });

  it('ouvre directement l’installation du navigateur quand elle est proposée', async () => {
    useAgent(ANDROID, 5);
    const prompt = vi.fn(async () => {});
    const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt, userChoice: Promise.resolve({ outcome: 'accepted' as const }),
    });
    act(() => { window.dispatchEvent(event); });
    expect(event.defaultPrevented).toBe(true);
    render(<InstallAppButton variant="card" />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Installer l’application/ })); });
    expect(prompt).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('guide vers Chrome sur Android quand le navigateur ne propose pas l’installation', () => {
    useAgent(ANDROID, 5);
    render(<InstallAppButton />);
    fireEvent.click(screen.getByRole('button', { name: /Installer l’app/ }));
    expect(screen.getByRole('dialog', { name: 'Installer sur Android' })).toBeDefined();
  });

  it('demande d’ouvrir le vrai navigateur depuis Facebook', () => {
    useAgent(FACEBOOK, 5);
    render(<InstallAppButton />);
    fireEvent.click(screen.getByRole('button', { name: /Installer l’app/ }));
    expect(screen.getByRole('dialog', { name: 'Ouvrez Bamousso dans votre navigateur' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Copier le lien du site' })).toBeDefined();
  });

  it('renvoie vers le téléphone depuis un ordinateur, et se ferme avec Échap', () => {
    useAgent(WINDOWS, 0);
    render(<InstallAppButton />);
    fireEvent.click(screen.getByRole('button', { name: /Installer l’application/ }));
    expect(screen.getByRole('dialog', { name: 'Installer sur votre téléphone' })).toBeDefined();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('disparaît quand Bamousso est déjà ouvert comme application', () => {
    useAgent(ANDROID, 5);
    window.matchMedia = vi.fn(() => ({ matches: true }) as MediaQueryList);
    try {
      render(<InstallAppButton />);
      expect(screen.queryByRole('button')).toBeNull();
    } finally {
      delete (window as Partial<Window>).matchMedia;
    }
  });
});
