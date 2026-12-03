import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import type { KitchenTicketPayload } from '@ordio/shared';
import { KitchenTicketSlip } from '../ui/kitchen-ticket-slip';
import { Button } from '../ui/button';
import { Screen } from '../ui/screen';
import { colors, space, type } from '../theme';
import { ScreenHeader } from '../ui/kit';

const samples: Array<{ label: string; payload: KitchenTicketPayload }> = [
  {
    label: 'Primera ronda',
    payload: {
      dailyNumber: 14,
      createdAtIso: new Date().toISOString(),
      round: 1,
      lines: [
        { name: 'Taco asada', qty: 4, kind: 'add' },
        { name: 'Agua del día', qty: 2, kind: 'add' },
      ],
    },
  },
  {
    label: 'Ronda extra',
    payload: {
      dailyNumber: 14,
      createdAtIso: new Date().toISOString(),
      round: 2,
      tableLabel: 'Barra',
      lines: [{ name: 'Taco arrachera', qty: 2, kind: 'add' }],
    },
  },
  {
    label: 'Corrección (VOID)',
    payload: {
      dailyNumber: 14,
      createdAtIso: new Date().toISOString(),
      round: 3,
      lines: [
        { name: 'Taco asada', qty: 1, kind: 'void' },
        { name: 'Quesadilla asada', qty: 1, kind: 'add' },
      ],
    },
  },
];

export default function KitchenPreviewScreen() {
  return (
    <Screen padded={false}>
      <View style={{ paddingHorizontal: space[20], paddingTop: space[8], paddingBottom: space[16] }}>
        <ScreenHeader
          title="Vista de comanda"
          subtitle="Así sale el ticket de cocina (80 mm). Solo lleva lo nuevo de cada envío."
          backLabel="Venta"
          onBack={() => router.back()}
        />
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: space[16], paddingBottom: space[24], gap: space[24] }}
        showsVerticalScrollIndicator={false}
      >
        {samples.map((sample) => (
          <View key={sample.label} style={{ gap: space[8] }}>
            <Text style={{ fontSize: type.meta, fontWeight: '700', letterSpacing: 1.2, color: colors.textMuted }}>
              {sample.label.toUpperCase()}
            </Text>
            <KitchenTicketSlip payload={sample.payload} />
          </View>
        ))}
      </ScrollView>

      <View style={{ paddingHorizontal: space[16], paddingBottom: space[12] }}>
        <Button label="Volver a venta" variant="secondary" onPress={() => router.back()} />
      </View>
    </Screen>
  );
}
