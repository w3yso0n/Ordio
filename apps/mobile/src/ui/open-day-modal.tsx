import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, Text, View } from 'react-native';
import { openCashDay } from '../lib/orders-api';
import { isNetworkError } from '../lib/network';
import { Button } from './button';
import { Field } from './field';
import { colors, space, type } from '../theme';

type Props = {
  visible: boolean;
  onClose: () => void;
  /** Se llama con el día ya abierto en el servidor. */
  onOpened: () => void;
};

function parseCents(raw: string): number | null {
  const clean = raw.replace(/[$\s]/g, '').replace(',', '.');
  if (clean === '') return 0;
  if (!/^\d+(\.\d{0,2})?$/.test(clean)) return null;
  return Math.round(Number(clean) * 100);
}

export function OpenDayModal({ visible, onClose, onOpened }: Props) {
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (visible) {
      setAmount('');
      setError(undefined);
    }
  }, [visible]);

  async function submit() {
    if (busy) return;
    const cents = parseCents(amount);
    if (cents == null) {
      setError('Escribe una cantidad válida, por ejemplo 500 o 500.50');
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
          ? 'Necesitas internet para abrir el día. Conéctate y vuelve a intentar.'
          : (err as Error).message || 'No se pudo abrir el día.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <Pressable
          style={{ flex: 1, backgroundColor: 'rgba(25,26,24,0.55)', justifyContent: 'flex-end' }}
          onPress={busy ? undefined : onClose}
        >
          <Pressable
            onPress={(event) => event.stopPropagation()}
            style={{
              backgroundColor: colors.background,
              borderTopLeftRadius: 20,
              borderTopRightRadius: 20,
              padding: space[20],
              paddingBottom: space[32],
              gap: space[16],
            }}
          >
            <View style={{ alignItems: 'center' }}>
              <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border }} />
            </View>
            <View style={{ gap: space[4] }}>
              <Text style={{ fontSize: type.title, fontWeight: '700', color: colors.textPrimary }}>Abrir el día</Text>
              <Text style={{ fontSize: type.secondary, color: colors.textSecondary }}>
                ¿Con cuánto efectivo empieza la caja hoy?
              </Text>
            </View>
            <Field
              label="Fondo inicial (MXN)"
              value={amount}
              onChangeText={setAmount}
              placeholder="0.00"
              keyboardType="decimal-pad"
              autoFocus
              returnKeyType="done"
              onSubmitEditing={() => void submit()}
              error={error}
              editable={!busy}
            />
            <Button label={busy ? 'Abriendo…' : 'Abrir día'} onPress={() => void submit()} disabled={busy} />
            <Button label="Cancelar" variant="ghost" onPress={onClose} disabled={busy} />
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}
