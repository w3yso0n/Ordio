import { Platform } from 'react-native';

let started = false;

/** True cuando la caja corre como app añadida a la pantalla de inicio (sin barra de Safari). */
export function isStandaloneWebApp(): boolean {
  if (Platform.OS !== 'web') return true;
  const nav = globalThis.navigator as Navigator & { standalone?: boolean };
  if (nav?.standalone) return true;
  try {
    return globalThis.matchMedia?.('(display-mode: standalone)').matches ?? false;
  } catch {
    return false;
  }
}

/** iPhone/iPad en Safari (para mostrar cómo instalarla). */
export function isIosBrowser(): boolean {
  if (Platform.OS !== 'web') return false;
  const ua = globalThis.navigator?.userAgent ?? '';
  const iPadOs = /Macintosh/.test(ua) && (globalThis.navigator?.maxTouchPoints ?? 0) > 1;
  return /iPhone|iPad|iPod/.test(ua) || iPadOs;
}

/**
 * Arranque de la versión web: registra el service worker (la app abre sin internet)
 * y pide que el navegador no borre los datos guardados de la caja.
 */
export function setupWebApp() {
  if (Platform.OS !== 'web' || started) return;
  started = true;

  const nav = globalThis.navigator;
  // Requiere HTTPS (o localhost). Por IP local (http://192.168…) la app funciona, pero no abre sin red.
  if (nav?.serviceWorker && globalThis.isSecureContext) {
    const base = process.env.EXPO_BASE_URL ?? '';
    nav.serviceWorker.register(`${base}/sw.js`, { scope: `${base}/` }).catch(() => {
      /* Sin service worker la caja funciona igual, solo necesita red para abrir. */
    });
  }
  void nav?.storage?.persist?.().catch(() => {});
}
