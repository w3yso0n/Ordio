import { Platform } from 'react-native';
import { randomUUID as expoRandomUUID } from 'expo-crypto';

/**
 * UUID v4. En navegador `crypto.randomUUID` solo existe con HTTPS; al probar la web por IP local
 * (http://192.168…) se arma con `getRandomValues`, que sí está disponible.
 */
export function randomUUID(): string {
  if (Platform.OS !== 'web') return expoRandomUUID();
  const c = globalThis.crypto;
  if (typeof c?.randomUUID === 'function') return c.randomUUID();
  const bytes = new Uint8Array(16);
  if (typeof c?.getRandomValues === 'function') c.getRandomValues(bytes);
  else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
