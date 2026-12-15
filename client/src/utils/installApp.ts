import { useSyncExternalStore } from 'react';
import { Capacitor } from '@capacitor/core';

/**
 * Installation de Bamousso comme application sur téléphone, tablette ou ordinateur.
 *
 * Chrome, Edge et Samsung Internet (Android, ordinateur) proposent l'installation par
 * l'événement « beforeinstallprompt » : on le garde pour l'ouvrir au clic sur notre bouton.
 * Safari (iPhone, iPad) n'a pas cet événement : on affiche alors la marche à suivre.
 * Ce module doit être importé au démarrage (main.tsx), car l'événement arrive très tôt.
 */

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

export type InstallPlatform = 'ios' | 'android' | 'desktop';

let deferredPrompt: InstallPromptEvent | null = null;
let justInstalled = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(listener => listener());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault(); // notre bouton remplace la petite bannière du navigateur
    deferredPrompt = event as InstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    justInstalled = true;
    notify();
  });
}

export function detectPlatform(userAgent = navigator.userAgent, maxTouchPoints = navigator.maxTouchPoints ?? 0): InstallPlatform {
  if (/iPhone|iPad|iPod/i.test(userAgent)) return 'ios';
  // iPadOS se présente comme un Mac : on le reconnaît à son écran tactile
  if (/Macintosh/i.test(userAgent) && maxTouchPoints > 1) return 'ios';
  if (/Android/i.test(userAgent)) return 'android';
  return 'desktop';
}

/** Navigateurs intégrés (Facebook, Instagram, TikTok…) : l'installation y est impossible. */
export function isInAppBrowser(userAgent = navigator.userAgent) {
  return /FBAN|FBAV|FB_IAB|Instagram|Line\/|TikTok|Snapchat|; wv\)/i.test(userAgent);
}

/** Vrai quand Bamousso est déjà ouvert comme application installée. */
export function isRunningAsApp() {
  if (Capacitor.isNativePlatform()) return true;
  const standalone = typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches;
  return standalone || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const snapshot = () => `${Boolean(deferredPrompt)}|${justInstalled}`;

export function useInstallApp() {
  useSyncExternalStore(subscribe, snapshot, snapshot);
  return {
    platform: detectPlatform(),
    inAppBrowser: isInAppBrowser(),
    installed: justInstalled || isRunningAsApp(),
    canPromptInstall: Boolean(deferredPrompt),
    /** Ouvre la fenêtre d'installation du navigateur. Renvoie vrai si l'utilisateur accepte. */
    async promptInstall() {
      const event = deferredPrompt;
      if (!event) return false;
      deferredPrompt = null; // l'événement ne sert qu'une fois
      notify();
      await event.prompt();
      const { outcome } = await event.userChoice;
      return outcome === 'accepted';
    },
  };
}
