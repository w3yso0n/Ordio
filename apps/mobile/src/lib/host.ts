import Constants from 'expo-constants';
import { Platform } from 'react-native';

const PROD_API = 'https://api-ordio.dogix.tech/api';
const PROD_ADMIN = 'https://ordio.dogix.tech';

function packagerHost(): string | null {
  const candidates = [
    Constants.expoConfig?.hostUri,
    Constants.expoGoConfig?.debuggerHost,
  ].filter(Boolean) as string[];

  for (const value of candidates) {
    const host = value.split(':')[0];
    if (host && host !== 'localhost' && host !== '127.0.0.1') return host;
  }
  return null;
}

export function apiBaseUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '');
  // En un teléfono físico localhost es el propio teléfono; en el navegador sí es la computadora.
  if (fromEnv && (Platform.OS === 'web' || !/localhost|127\.0\.0\.1/i.test(fromEnv))) return fromEnv;

  const fromExtra = String(Constants.expoConfig?.extra?.apiUrl ?? '').replace(/\/$/, '');
  if (fromExtra) return fromExtra;

  const host = packagerHost();
  if (host) return `http://${host}:3001/api`;

  return PROD_API;
}

export const API = apiBaseUrl();

/**
 * Dirección del panel de administración (para el botón «Administrar el negocio»).
 * En producción se define con EXPO_PUBLIC_ADMIN_URL; en desarrollo se usa el panel local.
 */
export function adminPanelUrl(): string | null {
  const fromEnv = process.env.EXPO_PUBLIC_ADMIN_URL?.replace(/\/$/, '');
  if (fromEnv) return fromEnv;
  if (/localhost|127\.0\.0\.1/.test(API)) return 'http://localhost:3002';
  return PROD_ADMIN;
}
