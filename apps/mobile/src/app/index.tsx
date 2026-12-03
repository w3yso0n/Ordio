import { useEffect, useState } from 'react';
import { Redirect, useLocalSearchParams, type Href } from 'expo-router';
import { hasStoredSession } from '../lib/api';
import { loadDeviceContext } from '../lib/local-checks';
import { pendingCount } from '../lib/sync-queue';

export default function Index() {
  const [href, setHref] = useState<Href | null>(null);
  // El panel abre la caja con ?code=CODIGO para no tener que escribirlo.
  const { code } = useLocalSearchParams<{ code?: string }>();

  useEffect(() => {
    void (async () => {
      const wanted = code ? String(code).toUpperCase() : '';
      const current = loadDeviceContext()?.activationCode;
      // Enlace del panel con otra sucursal: se vuelve a vincular, salvo que haya ventas sin subir.
      if (wanted && current && wanted !== current && pendingCount() === 0) {
        setHref({ pathname: '/pair', params: { code: wanted } } as Href);
        return;
      }
      if (await hasStoredSession('cashier')) {
        setHref('/sale');
        return;
      }
      if (await hasStoredSession('device')) {
        setHref('/pin');
        return;
      }
      setHref(code ? ({ pathname: '/pair', params: { code } } as Href) : '/pair');
    })();
  }, [code]);

  if (!href) return null;
  return <Redirect href={href} />;
}
