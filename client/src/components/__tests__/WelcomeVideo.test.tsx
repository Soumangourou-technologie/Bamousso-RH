import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import WelcomeVideo from '../WelcomeVideo';

let reducedMotion = false;
let motionChange: (() => void) | undefined;
const play = vi.fn(function (this: HTMLMediaElement) { this.dispatchEvent(new Event('play')); return Promise.resolve(); });
const pause = vi.fn(function (this: HTMLMediaElement) { this.dispatchEvent(new Event('pause')); });
beforeEach(() => {
  reducedMotion = false;
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(play);
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(pause);
  vi.stubGlobal('matchMedia', vi.fn(() => ({
    get matches() { return reducedMotion; },
    addEventListener: (_event: string, callback: () => void) => { motionChange = callback; },
    removeEventListener: vi.fn(),
  })));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.clearAllMocks(); motionChange = undefined; });
function mount() { return render(<MemoryRouter><WelcomeVideo src="/bamousso/welcome.mp4" /></MemoryRouter>); }

describe('Vidéo d’accueil', () => {
  it('garde les deux accès visibles et démarre sans son', async () => {
    const view = mount();
    expect(screen.getByRole('link', { name: 'Je suis un particulier' }).getAttribute('href')).toBe('/particulier');
    expect(screen.getByRole('link', { name: 'Je suis une entreprise' }).getAttribute('href')).toBe('/entreprise');
    expect(view.container.querySelector('video')?.muted).toBe(true);
    expect(view.container.querySelector('video')?.playsInline).toBe(true);
    await waitFor(() => expect(play).toHaveBeenCalledTimes(1));
  });
  it('active le son et reprend le message au début', () => {
    const view = mount();
    const element = view.container.querySelector('video')!;
    element.currentTime = 5;
    fireEvent.click(screen.getByRole('button', { name: 'Activer le son' }));
    expect(element.muted).toBe(false);
    expect(element.currentTime).toBe(0);
    expect(screen.getByRole('button', { name: 'Couper le son' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Couper le son' }));
    expect(element.muted).toBe(true);
  });
  it('désactive la lecture automatique si les animations sont réduites', () => {
    reducedMotion = true;
    mount();
    expect(play).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Lire la vidéo' })).toBeDefined();
  });
  it('réagit au changement de préférence de mouvement', () => {
    mount(); pause.mockClear();
    reducedMotion = true; motionChange?.();
    expect(pause).toHaveBeenCalledTimes(1);
  });
  it('conserve la présentation et les accès si le fichier ne se charge pas', () => {
    const view = mount();
    fireEvent.error(view.container.querySelector('video')!);
    expect(view.container.querySelector('video')).toBeNull();
    expect(screen.getByRole('heading', { level: 1 })).toBeDefined();
    expect(screen.getByRole('link', { name: 'Je suis une entreprise' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Activer le son' })).toBeNull();
  });
});
