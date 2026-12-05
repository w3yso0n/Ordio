import { useCallback, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { businessDateIso, DEFAULT_TIME_ZONE, formatMxn, type ReceiptPayload } from '@ordio/shared';
import { fetchOrder, listOpenChecks, listPaidSales, saveOrder, type LocalPaidSale, type OpenCheckSummary } from '../lib/orders-api';
import { flushSyncQueue } from '../lib/sync-queue';
import { loadTicket, parkCurrentTicket } from '../lib/ticket-store';
import { confirmDeleteCheck } from '../lib/delete-check';
import { Button } from '../ui/button';
import { ReceiptTicketModal } from '../ui/receipt-ticket-modal';
import { Screen } from '../ui/screen';
import { EmptyState, Pill, ScreenHeader, SectionLabel } from '../ui/kit';
import { showDialog } from '../ui/dialog';
import { colors, elevation, radius, space, tabular, type } from '../theme';

function timeAgo(iso: string) {
  const mins = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `hace ${mins} min`;
  const hours = Math.round(mins / 60);
  return `hace ${hours} h`;
}

/** «Del 2 dic» si la cuenta es de otro día de negocio (sus números no son los de hoy). */
function otherDayLabel(iso: string) {
  const date = new Date(iso);
  if (businessDateIso(date) === businessDateIso()) return null;
  return `Del ${date.toLocaleDateString('es-MX', { day: 'numeric', month: 'short', timeZone: DEFAULT_TIME_ZONE })}`;
}

function startFreshAccount() {
  const parked = parkCurrentTicket();
  if (parked) void saveOrder(parked).catch(() => {});
  router.replace('/sale');
}

export default function ChecksScreen() {
  const [checks, setChecks] = useState<OpenCheckSummary[]>([]);
  const [paid, setPaid] = useState<LocalPaidSale[]>([]);
  const [loading, setLoading] = useState(true);
  const [receipt, setReceipt] = useState<ReceiptPayload | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      await flushSyncQueue();
      setChecks(await listOpenChecks());
      setPaid(listPaidSales());
    } catch (err) {
      setChecks(await listOpenChecks().catch(() => []));
      setPaid(listPaidSales());
      showDialog('No se pudieron cargar las cuentas', (err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  async function openCheck(check: OpenCheckSummary) {
    try {
      const parked = parkCurrentTicket();
      if (parked && parked.id !== check.id) void saveOrder(parked).catch(() => {});
      const order = await fetchOrder(check.id);
      loadTicket(order);
      router.replace('/confirm');
    } catch (err) {
      showDialog('No se pudo abrir la cuenta', (err as Error).message);
    }
  }

  const totalOpen = useMemo(() => checks.reduce((sum, check) => sum + check.totalCents, 0), [checks]);
  const pendingPaid = paid.filter((item) => !item.synced).length;

  return (
    <Screen
      padded={false}
      footer={
        <View style={{ paddingHorizontal: space[16], paddingVertical: space[12] }}>
          <Button label="+ Nueva cuenta" onPress={startFreshAccount} size="lg" />
        </View>
      }
    >
      <View style={{ paddingHorizontal: space[20], paddingTop: space[8], paddingBottom: space[12] }}>
        <ScreenHeader
          title="Cuentas"
          subtitle={
            checks.length === 0
              ? 'No hay cuentas pendientes de cobro.'
              : `${checks.length} ${checks.length === 1 ? 'abierta' : 'abiertas'} · ${formatMxn(totalOpen)} por cobrar`
          }
          backLabel="Venta"
          onBack={() => router.back()}
        />
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: space[16], paddingBottom: space[24], gap: space[8] }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void refresh()} />}
      >
        {checks.length === 0 && !loading ? (
          <EmptyState
            glyph="🧾"
            title="Todo cobrado"
            body="Cuando mandes un pedido a cocina sin cobrar, aparecerá aquí para cobrarlo después."
          />
        ) : (
          checks.map((check) => (
            <Pressable
              key={check.id}
              onPress={() => void openCheck(check)}
              accessibilityRole="button"
              accessibilityLabel={`Cuenta ${check.dailyNumber ?? ''}${check.tableLabel ? ` ${check.tableLabel}` : ''}, ${formatMxn(check.totalCents)}`}
              style={({ pressed }) => [
                {
                  backgroundColor: pressed ? colors.brandSoft : colors.surface,
                  borderWidth: 1,
                  borderColor: pressed ? colors.brand : colors.border,
                  borderRadius: radius.lg,
                  padding: space[16],
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: space[12],
                },
                elevation(1),
              ]}
            >
              <View
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: radius.lg,
                  backgroundColor: colors.ink,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={[{ fontSize: 18, fontWeight: '800', color: colors.onInk }, tabular]}>#{check.dailyNumber ?? '—'}</Text>
              </View>
              <View style={{ flex: 1, gap: 6 }}>
                {check.tableLabel ? (
                  <Text numberOfLines={1} style={{ fontSize: type.body, fontWeight: '700', color: colors.textPrimary }}>
                    {check.tableLabel}
                  </Text>
                ) : null}
                <Text style={{ fontSize: type.secondary, color: colors.textSecondary }}>
                  {check.itemCount} {check.itemCount === 1 ? 'artículo' : 'artículos'} · {timeAgo(check.createdAt)}
                </Text>
                {otherDayLabel(check.createdAt) ? <Pill label={otherDayLabel(check.createdAt)!} tone="warning" /> : null}
                {check.pendingKitchenQty > 0 ? (
                  <Pill label={`${check.pendingKitchenQty} sin enviar`} tone="brand" />
                ) : (
                  <Pill label="En cocina" tone="success" />
                )}
              </View>
              <View style={{ alignItems: 'flex-end', gap: 2 }}>
                <Text style={[{ fontSize: 18, fontWeight: '800', color: colors.textPrimary }, tabular]}>
                  {formatMxn(check.totalCents)}
                </Text>
                <Text style={{ fontSize: type.meta, fontWeight: '700', color: colors.brand }}>Abrir ›</Text>
                <Pressable
                  onPress={() =>
                    confirmDeleteCheck(
                      // Si todo lo de la cuenta sigue «sin enviar», nada salió a cocina.
                      { id: check.id, dailyNumber: check.dailyNumber, hasSent: check.pendingKitchenQty < check.itemCount },
                      () => void refresh(),
                    )
                  }
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`Eliminar la cuenta ${check.dailyNumber ?? ''}`}
                  style={{ marginTop: space[6] }}
                >
                  <Text style={{ fontSize: type.meta, fontWeight: '700', color: colors.danger }}>Eliminar</Text>
                </Pressable>
              </View>
            </Pressable>
          ))
        )}

        {paid.length > 0 ? (
          <View style={{ marginTop: space[20], gap: space[8] }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <SectionLabel>Cobradas en este teléfono</SectionLabel>
              {pendingPaid > 0 ? <Pill label={`${pendingPaid} por subir`} tone="warning" dot /> : null}
            </View>
            {paid.slice(0, 20).map((sale) => (
              <Pressable
                key={sale.orderId}
                onPress={() => setReceipt(sale.receipt)}
                accessibilityRole="button"
                accessibilityLabel={`Ver ticket de la cuenta ${sale.dailyNumber ?? ''}`}
                style={({ pressed }) => ({
                  backgroundColor: pressed ? colors.surfaceSecondary : colors.surface,
                  borderRadius: radius.lg,
                  paddingVertical: space[12],
                  paddingHorizontal: space[16],
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: space[12],
                })}
              >
                <Text style={[{ width: 44, fontSize: type.body, fontWeight: '800', color: colors.textSecondary }, tabular]}>
                  #{sale.dailyNumber ?? '—'}
                </Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: type.secondary, fontWeight: '600', color: colors.textPrimary }}>
                    {sale.method === 'cash' ? 'Efectivo' : 'Transferencia'}
                  </Text>
                  <Text style={{ fontSize: type.meta, color: colors.textMuted }}>
                    {timeAgo(sale.paidAt)}
                    {sale.synced ? '' : ' · por subir'}
                  </Text>
                </View>
                <Text style={[{ fontSize: type.body, fontWeight: '800', color: colors.textPrimary }, tabular]}>
                  {formatMxn(sale.totalCents)}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </ScrollView>

      <ReceiptTicketModal visible={Boolean(receipt)} payload={receipt} onClose={() => setReceipt(null)} />
    </Screen>
  );
}
