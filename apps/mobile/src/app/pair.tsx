import { useEffect, useRef, useState } from 'react';
import { Image, Linking, Platform, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { clearCashierSession, decodeJwtPayload, saveSession } from '../lib/api';
import { queueClear } from '../db/client';
import { API, adminPanelUrl } from '../lib/host';
import { clearLocalSaleData, saveDeviceContext } from '../lib/local-checks';
import { resetTicketStore } from '../lib/ticket-store';
import { isIosBrowser, isStandaloneWebApp } from '../lib/web-app';
import { Button } from '../ui/button';
import { Field } from '../ui/field';
import { Notice } from '../ui/kit';
import { Screen } from '../ui/screen';
import { colors, elevation, space, type } from '../theme';

const logo = require('../../assets/images/logo.png');
const adminUrl = adminPanelUrl();

export default function PairScreen() {
  const params = useLocalSearchParams<{ code?: string }>();
  const linkCode = String(params.code ?? '').replace(/[^A-Za-z0-9-]/g, '').toUpperCase();
  const [code, setCode] = useState(linkCode);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const showInstall = isIosBrowser() && !isStandaloneWebApp();

  // Si llegó desde el panel con el código, vincula sola.
  const autoTried = useRef(false);
  useEffect(() => {
    if (linkCode.length >= 4 && !autoTried.current) {
      autoTried.current = true;
      void pair(linkCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkCode]);

  async function pair(value = code) {
    if (busy) return;
    if (value.trim().length < 4) {
      setError('Escribe el código de tu negocio (mínimo 4 letras).');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const res = await fetch(`${API}/auth/device/pair`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          activationCode: value.trim(),
          name: Platform.OS === 'web' ? 'Caja web' : 'Caja 1',
          platform: Platform.OS === 'ios' || Platform.OS === 'web' ? Platform.OS : 'android',
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.accessToken) {
        if (res.status === 401) throw new Error('Ese código no existe. Revísalo en el panel, en Ajustes.');
        const message = Array.isArray(data?.message) ? data.message.join(', ') : data?.message;
        throw new Error(typeof message === 'string' ? message : 'No se pudo vincular. Reintenta.');
      }
      await saveSession('device', { accessToken: data.accessToken, refreshToken: data.refreshToken });
      await clearCashierSession();
      clearLocalSaleData();
      resetTicketStore();
      queueClear();
      const claims = decodeJwtPayload(data.accessToken);
      saveDeviceContext({
        branchId: claims?.branchId ?? data.branch?.id ?? data.device?.branchId,
        deviceId: claims?.deviceId ?? data.device?.id,
        branchName: data.branch?.name,
        activationCode: value.trim().toUpperCase(),
      });
      router.replace('/pin');
    } catch (err) {
      const message = (err as Error).message || '';
      setError(/fetch|network/i.test(message) ? 'Sin internet. La primera vez necesitas conexión.' : message || 'No se pudo vincular. Reintenta.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen padded={false}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: space[24], gap: space[32] }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: 'center', gap: space[16] }}>
          <Image source={logo} style={[{ width: 76, height: 76, borderRadius: 20 }, elevation(2) as object]} />
          <View style={{ alignItems: 'center', gap: space[8] }}>
            <Text style={{ fontSize: 28, fontWeight: '800', letterSpacing: -0.6, color: colors.textPrimary, textAlign: 'center' }}>
              Bienvenido a Ordio
            </Text>
            <Text style={{ fontSize: type.body, lineHeight: 22, color: colors.textSecondary, textAlign: 'center', maxWidth: 320 }}>
              Escribe el código de tu negocio para empezar a vender. Solo se hace una vez.
            </Text>
          </View>
        </View>

        <View style={{ gap: space[16] }}>
          <Field
            label="Código del negocio"
            value={code}
            onChangeText={(value) => {
              setCode(value.replace(/[^A-Za-z0-9-]/g, '').toUpperCase());
              if (error) setError('');
            }}
            placeholder="Ej. LUNA"
            autoCapitalize="characters"
            autoCorrect={false}
            autoComplete="off"
            textContentType="none"
            importantForAutofill="no"
            spellCheck={false}
            returnKeyType="go"
            onSubmitEditing={() => void pair()}
            error={error}
            hint="Lo encuentras en el panel web, en Ajustes."
            big
            style={{ letterSpacing: 2 }}
          />
          <Button label={busy ? 'Vinculando…' : 'Empezar a vender'} onPress={() => void pair()} disabled={busy} size="lg" />
        </View>

        {adminUrl ? (
          <Button
            label="Soy el dueño: ir al panel"
            variant="ghost"
            onPress={() => {
              const target = `${adminUrl}/login`;
              if (Platform.OS === 'web') globalThis.location?.assign(target);
              else void Linking.openURL(target);
            }}
          />
        ) : null}

        {showInstall ? (
          <Notice
            tone="brand"
            title="Instálala en tu iPhone"
            body="Toca Compartir (cuadro con flecha ↑) y luego «Agregar a inicio». Así abre como app, aun sin internet."
          />
        ) : null}
      </ScrollView>
    </Screen>
  );
}
