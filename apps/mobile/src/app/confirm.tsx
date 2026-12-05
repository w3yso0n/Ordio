import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { formatMxn, type KitchenTicketPayload } from '@ordio/shared';
import { pendingKitchenQty, type LocalOrderItem } from '../lib/order-engine';
import { isCashClosedError, saleErrorMessage } from '../lib/network';
import { saveOrder, sendOrder, voidOrder } from '../lib/orders-api';
import { asksCheckName } from '../lib/catalog-cache';
import { Field } from '../ui/field';
import { printer, tryPrint } from '../print';
import { peekTicket, setTicketItemQty, setTicketName, startNewTicket, useTicket } from '../lib/ticket-store';
import { confirmDeleteCheck } from '../lib/delete-check';
import { Button } from '../ui/button';
import { KitchenTicketModal } from '../ui/kitchen-ticket-modal';
import { Money } from '../ui/money';
import { OpenDayModal } from '../ui/open-day-modal';
import { Screen } from '../ui/screen';
import { EmptyState, Pill, ScreenHeader } from '../ui/kit';
import { showDialog } from '../ui/dialog';
import { colors, elevation, radius, space, tabular, type } from '../theme';

export default function ConfirmScreen() {
  const ticket = useTicket();
  const [busy, setBusy] = useState(false);
  const [kitchenPreview, setKitchenPreview] = useState<KitchenTicketPayload | null>(null);
  const [askOpenDay, setAskOpenDay] = useState(false);
  const count = ticket.items.reduce((sum, item) => sum + item.qty, 0);
  const pending = pendingKitchenQty(ticket);
  const askName = asksCheckName();
  const numberLabel = ticket.dailyNumber != null ? `Cuenta #${ticket.dailyNumber}` : 'Pedido';
  const title = ticket.tableLabel ? `${numberLabel} · ${ticket.tableLabel}` : numberLabel;

  /** Cuenta ya guardada: el nombre nuevo se sube al salir del campo. */
  function saveName() {
    const current = peekTicket();
    if (current.dailyNumber == null || current.items.length === 0) return;
    void saveOrder(current).catch(() => {});
  }

  async function handleSend() {
    if (busy || pending === 0) return;
    setBusy(true);
    try {
      const result = await sendOrder(ticket);
      startNewTicket();
      if (result.kitchen) {
        await tryPrint(() => printer.printKitchenTicket(result.kitchen!));
        setKitchenPreview(result.kitchen);
        return;
      }
      router.replace('/sale');
    } catch (err) {
      // Solo con un servidor viejo: el nuevo abre el día solo.
      if (isCashClosedError(err)) setAskOpenDay(true);
      else showDialog('No se pudo enviar', saleErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function changeQty(item: LocalOrderItem, nextQty: number) {
    const next = Math.max(0, Math.floor(nextQty));
    // Lo que ya salió a cocina no se borra desde la caja: lo anula el dueño o un admin en el panel.
    if (next < item.sentQty) {
      showDialog(
        'Ya está en cocina',
        `«${item.nameSnapshot}» ya se mandó a cocina, así que no se puede quitar desde aquí.

Si fue un error, el dueño o un admin anula la cuenta en el panel: Caja → Anular.`,
      );
      return;
    }
    const emptiesSavedCheck =
      ticket.dailyNumber != null && ticket.items.every((row) => (row.id === item.id ? next : row.qty) === 0);
    if (!emptiesSavedCheck) {
      setTicketItemQty(item.id, next);
      return;
    }
    // Cuenta guardada que nunca fue a cocina: dejarla en 0 la borra de verdad (no solo de la pantalla).
    showDialog('¿Borrar la cuenta?', `La cuenta #${ticket.dailyNumber} se queda sin productos. Se borra y ya no sale en Cuentas.`, [
      { text: 'No borrar', style: 'cancel' },
      {
        text: 'Borrar cuenta',
        style: 'destructive',
        onPress: () => {
          const id = ticket.id;
          startNewTicket();
          void voidOrder(id)
            .then(() => router.replace('/sale'))
            .catch((err: Error) => showDialog('No se pudo borrar la cuenta', err.message));
        },
      },
    ]);
  }

  if (kitchenPreview) {
    return (
      <KitchenTicketModal
        visible
        payload={kitchenPreview}
        onClose={() => {
          setKitchenPreview(null);
          router.replace('/sale');
        }}
      />
    );
  }

  if (ticket.items.length === 0) {
    return (
      <Screen>
        <ScreenHeader title="Pedido" backLabel="Venta" onBack={() => router.replace('/sale')} />
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <EmptyState glyph="🛒" title="El pedido está vacío" body="Toca productos en la venta para agregarlos, o abre una cuenta que ya tengas." />
          <View style={{ gap: space[12] }}>
            <Button label="Volver a vender" onPress={() => router.replace('/sale')} size="lg" />
            <Button label="Ver cuentas abiertas" variant="secondary" onPress={() => router.push('/checks' as Href)} />
          </View>
        </View>
      </Screen>
    );
  }

  const everythingSent = pending === 0;

  return (
    <Screen
      footer={
        <View
          style={[
            {
              paddingHorizontal: space[16],
              paddingTop: space[16],
              paddingBottom: space[12],
              gap: space[12],
              backgroundColor: colors.surface,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
            },
            elevation(3),
          ]}
        >
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
            <View style={{ gap: 2 }}>
              <Text style={{ fontSize: type.meta, fontWeight: '700', letterSpacing: 1, color: colors.textMuted }}>TOTAL</Text>
              <Text style={{ fontSize: type.secondary, color: colors.textSecondary }}>
                {count} {count === 1 ? 'artículo' : 'artículos'}
              </Text>
            </View>
            <Money size={34}>{formatMxn(ticket.totalCents)}</Money>
          </View>
          {everythingSent ? (
            <Button
              label="Cobrar"
              trailing={formatMxn(ticket.totalCents)}
              onPress={() => router.push('/charge')}
              disabled={busy}
              size="lg"
            />
          ) : (
            <>
              <Button
                label={busy ? 'Enviando…' : `Enviar a cocina (${pending})`}
                onPress={() => void handleSend()}
                disabled={busy}
                size="lg"
              />
              <Button
                label="Cobrar ahora"
                trailing={formatMxn(ticket.totalCents)}
                variant="ink"
                onPress={() => router.push('/charge')}
                disabled={busy}
              />
            </>
          )}
          <View style={{ flexDirection: 'row', gap: space[8] }}>
            <Button label="+ Agregar más" variant="secondary" onPress={() => router.back()} disabled={busy} style={{ flex: 1 }} />
            <Button label="Cuentas" variant="ghost" onPress={() => router.push('/checks' as Href)} disabled={busy} style={{ flex: 1 }} />
          </View>
          {ticket.dailyNumber != null ? (
            <Pressable
              onPress={() =>
                confirmDeleteCheck(
                  { id: ticket.id, dailyNumber: ticket.dailyNumber, hasSent: ticket.items.some((item) => item.sentQty > 0) },
                  () => router.replace('/sale'),
                )
              }
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={`Eliminar la cuenta ${ticket.dailyNumber}`}
              style={{ alignSelf: 'center', paddingVertical: space[6], paddingHorizontal: space[12] }}
            >
              <Text style={{ fontSize: type.secondary, fontWeight: '700', color: colors.danger }}>Eliminar cuenta</Text>
            </Pressable>
          ) : null}
        </View>
      }
    >
      <ScreenHeader
        title={title}
        subtitle={everythingSent ? 'Todo está en cocina. Cuando terminen, cobra.' : 'Envía lo nuevo a cocina o cobra de una vez.'}
        backLabel="Venta"
        onBack={() => router.back()}
      />
      <ScrollView style={{ flex: 1, marginTop: space[16] }} contentContainerStyle={{ gap: space[8], paddingBottom: space[16] }}>
        {askName ? (
          <View style={{ marginBottom: space[8] }}>
            <Field
              label="Nombre de la cuenta"
              placeholder="Ej. Abraham"
              value={ticket.tableLabel ?? ''}
              onChangeText={setTicketName}
              onBlur={saveName}
              maxLength={40}
              autoCapitalize="words"
              returnKeyType="done"
            />
          </View>
        ) : null}
        {ticket.items.map((item) => {
          const itemPending = Math.max(0, item.qty - item.sentQty);
          return (
            <View
              key={item.id}
              style={[
                {
                  backgroundColor: colors.surface,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: radius.lg,
                  padding: space[12],
                  gap: space[8],
                },
                elevation(1),
              ]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space[12] }}>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text numberOfLines={2} style={{ fontSize: type.body, fontWeight: '700', color: colors.textPrimary }}>
                    {item.nameSnapshot}
                  </Text>
                  <Text style={[{ fontSize: type.meta, color: colors.textMuted }, tabular]}>{formatMxn(item.unitPriceCents)} c/u</Text>
                </View>
                <Text style={[{ fontSize: type.body, fontWeight: '800', color: colors.textPrimary }, tabular]}>
                  {formatMxn(item.lineTotalCents)}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View style={{ flexDirection: 'row', gap: space[6], flexWrap: 'wrap', flex: 1 }}>
                  {item.sentQty > 0 ? <Pill label={`${item.sentQty} en cocina`} tone="success" /> : null}
                  {itemPending > 0 ? <Pill label={`${itemPending} por enviar`} tone="brand" /> : null}
                </View>
                <Stepper qty={item.qty} onMinus={() => changeQty(item, item.qty - 1)} onPlus={() => changeQty(item, item.qty + 1)} />
              </View>
            </View>
          );
        })}
      </ScrollView>
      <OpenDayModal
        visible={askOpenDay}
        onClose={() => setAskOpenDay(false)}
        onOpened={() => {
          setAskOpenDay(false);
          void handleSend();
        }}
      />
    </Screen>
  );
}

function Stepper({ qty, onMinus, onPlus }: { qty: number; onMinus: () => void; onPlus: () => void }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: 22,
        backgroundColor: colors.surfaceSecondary,
        padding: 2,
      }}
    >
      <StepButton label="−" a11y={qty === 1 ? 'Quitar' : 'Restar uno'} onPress={onMinus} />
      <Text style={[{ minWidth: 34, textAlign: 'center', fontSize: type.body, fontWeight: '800', color: colors.textPrimary }, tabular]}>
        {qty}
      </Text>
      <StepButton label="+" a11y="Sumar uno" onPress={onPlus} />
    </View>
  );
}

function StepButton({ label, a11y, onPress }: { label: string; a11y: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      hitSlop={4}
      style={({ pressed }) => ({
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? colors.border : colors.surface,
      })}
    >
      <Text style={{ fontSize: 20, lineHeight: 22, fontWeight: '700', color: colors.textPrimary }}>{label}</Text>
    </Pressable>
  );
}
