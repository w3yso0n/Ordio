import { useState } from 'react';
import { Text, View } from 'react-native';
import { formatMxn, type ReceiptPayload } from '@ordio/shared';
import { canShareTicket, shareReceipt } from '../lib/share-ticket';
import { Button } from './button';
import { Sheet } from './kit';
import { ReceiptTicketSlip } from './receipt-ticket-slip';
import { colors, space, type } from '../theme';

type Props = {
  visible: boolean;
  payload: ReceiptPayload | null;
  onClose: () => void;
};

export function ReceiptTicketModal({ visible, payload, onClose }: Props) {
  const [shareNote, setShareNote] = useState('');
  if (!payload) return null;

  async function share() {
    if (!payload) return;
    try {
      const result = await shareReceipt(payload);
      setShareNote(result === 'copied' ? 'Ticket copiado. Pégalo en WhatsApp o mensaje.' : '');
    } catch {
      setShareNote('No se pudo compartir en este teléfono.');
    }
  }

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      scroll
      footer={
        <View style={{ gap: space[8] }}>
          <Button label="Listo, nueva venta" onPress={onClose} size="lg" />
          {canShareTicket() ? (
            <Button label="Compartir ticket" variant="secondary" onPress={() => void share()} />
          ) : null}
          {shareNote ? (
            <Text style={{ fontSize: type.meta, color: colors.textSecondary, textAlign: 'center' }}>{shareNote}</Text>
          ) : null}
        </View>
      }
    >
      <View style={{ alignItems: 'center', gap: space[6] }}>
        <View
          style={{
            width: 52,
            height: 52,
            borderRadius: 26,
            backgroundColor: colors.successMuted,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ fontSize: 26, color: colors.success, fontWeight: '800' }}>✓</Text>
        </View>
        <Text style={{ fontSize: type.heading, fontWeight: '800', color: colors.textPrimary, textAlign: 'center' }}>
          Cobrado {formatMxn(payload.totalCents)}
        </Text>
        <Text style={{ fontSize: type.secondary, color: colors.textSecondary, textAlign: 'center' }}>
          {payload.paymentMethod === 'cash' ? 'Efectivo' : 'Transferencia'}
          {payload.dailyNumber != null ? ` · Cuenta #${payload.dailyNumber}` : ''}
        </Text>
      </View>

      <ReceiptTicketSlip payload={payload} />

    </Sheet>
  );
}
