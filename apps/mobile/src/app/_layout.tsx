import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { hasApiConnection } from '../lib/api';
import { getSecureItem } from '../lib/secure-storage';
import { flushSyncQueue } from '../lib/sync-queue';
import { setupWebApp } from '../lib/web-app';
import { DialogHost } from '../ui/dialog';
import { colors } from '../theme';

export default function RootLayout() {
  useEffect(() => {
    const sync = () => {
      void (async () => {
        if (!(await getSecureItem('cashierToken'))) return;
        if (await hasApiConnection()) await flushSyncQueue();
      })();
    };
    sync();
    const timer = setInterval(sync, 20_000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync();
    });
    // En navegador, sube lo pendiente apenas vuelve la red.
    const onOnline = () => sync();
    if (Platform.OS === 'web') {
      setupWebApp();
      globalThis.addEventListener?.('online', onOnline);
    }
    return () => {
      clearInterval(timer);
      sub.remove();
      if (Platform.OS === 'web') globalThis.removeEventListener?.('online', onOnline);
    };
  }, []);

  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
          animation: Platform.OS === 'web' ? 'none' : 'default',
        }}
      />
      <DialogHost />
    </>
  );
}
