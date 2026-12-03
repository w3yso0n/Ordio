import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { openCashDay } from '../lib/orders-api';
import { isNetworkError } from '../lib/network';
import { Button } from './button';
import { Field } from './field';
import { Sheet } from './kit';
import { colors, space, type } from '../theme';

type Props = {
  visible: boolean;
  onClose: () => void;
  /** Se llama cuando el fondo quedó guardado en el servidor. */
  onOpened: () => void;
  /** Fondo que ya tiene el día (para mostrarlo al corregir). */
  currentCents?: number | null;
};

function parseCents(raw: string): number | null {
  const clean = raw.replace(/[$\s,]/g, '');
  if (clean === '') return 0;
  if (!/^\d+(\.\d{0,2})?$/.test(clean)) return null;
  return Math.round(Number(clean) * 100);
}

/**
 * Fondo de caja: con cuánto efectivo empezó el día. Es opcional; la venta nunca se frena
 * por no capturarlo (el día se abre solo en $0 y aquí se corrige cuando quieran).
 */
export function OpenDayModal({ visible, onClose, onOpened, currentCents }: Props) {
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (visible) {
      setAmount(currentCents ? String(currentCents / 100) : '');
      setError(undefined);
    }
  }, [visible, currentCents]);

  async function submit() {
    if (busy) return;
    const cents = parseCents(amount);
    if (cents == null) {
      setError('Escribe solo números, por ejemplo 500 o 500.50');
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      await openCashDay(cents);
      onOpened();
    } catch (err) {
      setError(
        isNetworkError(err)
          ? 'Sin internet no se puede guardar. Sigue vendiendo y captúralo cuando vuelva la red.'
          : (err as Error).message || 'No se pudo guardar.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet visible={visible} onClose={onClose} dismissable={!busy}>
      <View style={{ gap: space[4] }}>
        <Text style={{ fontSize: type.heading, fontWeight: '800', color: colors.textPrimary }}>Fondo de caja</Text>
        <Text style={{ fontSize: type.secondary, lineHeight: 20, color: colors.textSecondary }}>
          ¿Con cuánto efectivo empezaste hoy? Es opcional: puedes seguir vendiendo y capturarlo después.
        </Text>
      </View>
      <Field
        label="Efectivo al empezar"
        prefix="$"
        value={amount}
        onChangeText={setAmount}
        placeholder="0"
        keyboardType="decimal-pad"
        inputMode="decimal"
        autoFocus
        returnKeyType="done"
        onSubmitEditing={() => void submit()}
        error={error}
        editable={!busy}
        big
      />
      <View style={{ gap: space[8] }}>
        <Button label={busy ? 'Guardando…' : 'Guardar'} onPress={() => void submit()} disabled={busy} size="lg" />
        <Button label="Ahora no" variant="ghost" onPress={onClose} disabled={busy} />
      </View>
    </Sheet>
  );
}
