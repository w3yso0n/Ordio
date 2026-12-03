import { useState } from 'react';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { formatMxn, type ReceiptPayload } from '@ordio/shared';
import { isCashClosedError, saleErrorMessage } from '../lib/network';
import { payOrder } from '../lib/orders-api';
import { printer, tryPrint } from '../print';
import { clearTicket, useTicket } from '../lib/ticket-store';
import { Money } from '../ui/money';
import { OpenDayModal } from '../ui/open-day-modal';
import { ReceiptTicketModal } from '../ui/receipt-ticket-modal';
import { Screen } from '../ui/screen';
import { ScreenHeader } from '../ui/kit';
import { showDialog } from '../ui/dialog';
import { colors, elevation, radius, space, type } from '../theme';

type Method = 'cash' | 'transfer';

export default function ChargeScreen() {
  const order = useTicket();
  const [busy, setBusy] = useState<Method | null>(null);
  const [receipt, setReceipt] = useState<ReceiptPayload | null>(null);
  const [pendingMethod, setPendingMethod] = useState<Method | null>(null);
  const label = order.dailyNumber != null ? `Cuenta #${order.dailyNumber}` : 'Cobrar';

  async function pay(method: Method) {
    if (busy) return;
    setBusy(method);
    try {
      const result = await payOrder(order, method);
      if (result.kitchen) await tryPrint(() => printer.printKitchenTicket(result.kitchen!));
      await tryPrint(() => printer.printReceipt(result.receipt));
      clearTicket();
      setReceipt(result.receipt);
    } catch (err) {
      // Solo con un servidor viejo: el nuevo abre el día solo.
      if (isCashClosedError(err)) setPendingMethod(method);
      else showDialog('No se pudo cobrar', saleErrorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  if (receipt) {
    return (
      <ReceiptTicketModal
        visible
        payload={receipt}
        onClose={() => {
          setReceipt(null);
          router.replace('/sale');
        }}
      />
    );
  }

  return (
    <Screen>
      <ScreenHeader title={label} backLabel="Pedido" onBack={() => router.back()} />
      <View style={{ flex: 1, justifyContent: 'center', gap: space[40] }}>
        <View style={{ alignItems: 'center', gap: space[8] }}>
          <Text style={{ fontSize: type.meta, fontWeight: '800', letterSpacing: 1.4, color: colors.textMuted }}>TOTAL A COBRAR</Text>
          <Money size={52}>{formatMxn(order.totalCents ?? 0)}</Money>
        </View>
        <View style={{ gap: space[12] }}>
          <Text style={{ fontSize: type.secondary, fontWeight: '600', color: colors.textSecondary, textAlign: 'center' }}>
            ¿Cómo paga el cliente?
          </Text>
          <View style={{ flexDirection: 'row', gap: space[12] }}>
            <PayOption glyph="💵" label="Efectivo" busy={busy === 'cash'} disabled={!!busy} onPress={() => void pay('cash')} primary />
            <PayOption glyph="📲" label="Transferencia" busy={busy === 'transfer'} disabled={!!busy} onPress={() => void pay('transfer')} />
          </View>
        </View>
      </View>
      <OpenDayModal
        visible={pendingMethod != null}
        onClose={() => setPendingMethod(null)}
        onOpened={() => {
          const method = pendingMethod;
          setPendingMethod(null);
          if (method) void pay(method);
        }}
      />
    </Screen>
  );
}

function PayOption({
  glyph,
  label,
  onPress,
  busy,
  disabled,
  primary,
}: {
  glyph: string;
  label: string;
  onPress: () => void;
  busy: boolean;
  disabled: boolean;
  primary?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={`Cobrar con ${label}`}
      style={({ pressed }) => [
        {
          flex: 1,
          minHeight: 132,
          borderRadius: radius.xl,
          alignItems: 'center',
          justifyContent: 'center',
          gap: space[8],
          backgroundColor: primary ? (pressed ? colors.brandPressed : colors.brand) : pressed ? colors.surfaceSecondary : colors.surface,
          borderWidth: primary ? 0 : 1,
          borderColor: colors.border,
          opacity: disabled && !busy ? 0.5 : 1,
          transform: [{ scale: pressed ? 0.98 : 1 }],
        },
        elevation(2),
      ]}
    >
      <Text style={{ fontSize: 34 }}>{glyph}</Text>
      <Text style={{ fontSize: 18, fontWeight: '800', color: primary ? colors.onBrand : colors.textPrimary }}>
        {busy ? 'Cobrando…' : label}
      </Text>
    </Pressable>
  );
}
