import { Text, View } from 'react-native';
import type { KitchenTicketPayload } from '@ordio/shared';
import { Button } from './button';
import { Sheet } from './kit';
import { KitchenTicketSlip } from './kitchen-ticket-slip';
import { colors, space, type } from '../theme';

type Props = {
  visible: boolean;
  payload: KitchenTicketPayload | null;
  onClose: () => void;
};

export function KitchenTicketModal({ visible, payload, onClose }: Props) {
  if (!payload) return null;

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      scroll
      footer={<Button label="Listo, seguir vendiendo" onPress={onClose} size="lg" />}
    >
      <View style={{ alignItems: 'center', gap: space[6] }}>
        <View
          style={{
            width: 52,
            height: 52,
            borderRadius: 26,
            backgroundColor: colors.brandMuted,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ fontSize: 24 }}>🔥</Text>
        </View>
        <Text style={{ fontSize: type.heading, fontWeight: '800', color: colors.textPrimary, textAlign: 'center' }}>
          Enviado a cocina
        </Text>
        <Text style={{ fontSize: type.secondary, color: colors.textSecondary, textAlign: 'center' }}>
          {payload.dailyNumber ? `Cuenta #${payload.dailyNumber} · ` : ''}La cuenta queda abierta para cobrar después.
        </Text>
      </View>

      <KitchenTicketSlip payload={payload} />
    </Sheet>
  );
}
