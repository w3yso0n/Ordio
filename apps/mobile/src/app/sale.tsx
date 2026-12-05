import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { router, useFocusEffect, type Href } from 'expo-router';
import { formatMxn } from '@ordio/shared';
import { apiFetch, hasApiConnection } from '../lib/api';
import { addProductToTicket, useTicket } from '../lib/ticket-store';
import { pendingKitchenQty } from '../lib/order-engine';
import {
  loadCachedCatalog,
  parseCatalogSnapshot,
  patchCachedPin,
  saveCachedCatalog,
  type CatalogCategory,
  type CatalogProduct,
} from '../lib/catalog-cache';
import { fetchCashDay, pinProduct, type CashDayInfo } from '../lib/orders-api';
import { loadDeviceContext } from '../lib/local-checks';
import { confirmSignOut } from '../lib/session';
import { flushSyncQueue, pendingCount } from '../lib/sync-queue';
import { isIosBrowser, isStandaloneWebApp } from '../lib/web-app';
import { adminPanelUrl } from '../lib/host';
import { Screen } from '../ui/screen';
import { OpenDayModal } from '../ui/open-day-modal';
import { EmptyState, IconButton, MenuRow, Pill, Sheet } from '../ui/kit';
import { showDialog } from '../ui/dialog';
import { colors, elevation, radius, space, tabular, type } from '../theme';

const FREQUENT = 'frequent';
const adminUrl = adminPanelUrl();

/** Cambia a modo administración: en web se navega en la misma pestaña/app; en el teléfono abre el navegador. */
function openAdminPanel(url: string) {
  const target = `${url}/dashboard`;
  if (Platform.OS === 'web') globalThis.location?.assign(target);
  else void Linking.openURL(target);
}

export default function SaleScreen() {
  const ticket = useTicket();
  const { width } = useWindowDimensions();
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [categories, setCategories] = useState<CatalogCategory[]>([]);
  const [tab, setTab] = useState<string>(FREQUENT);
  const [refreshing, setRefreshing] = useState(false);
  const [offline, setOffline] = useState(false);
  const offlineRef = useRef(false);
  offlineRef.current = offline;
  const [queued, setQueued] = useState(0);
  const [cashDay, setCashDay] = useState<CashDayInfo | undefined>(undefined);
  const [askFund, setAskFund] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [choosing, setChoosing] = useState<CatalogProduct | null>(null);
  const branchName = loadDeviceContext()?.branchName;

  function applyCatalog(catalog: { products: CatalogProduct[]; categories: CatalogCategory[] }, keepTab = true) {
    setProducts(catalog.products);
    setCategories(catalog.categories);
    setTab((current) => {
      if (keepTab && (current === FREQUENT || catalog.categories.some((c) => c.id === current))) {
        if (current !== FREQUENT || catalog.products.some((p) => p.isPinned)) return current;
      }
      return catalog.products.some((p) => p.isPinned) ? FREQUENT : (catalog.categories[0]?.id ?? FREQUENT);
    });
  }

  async function fetchCatalog() {
    const data = await apiFetch('/catalog/snapshot');
    const catalog = parseCatalogSnapshot(data);
    saveCachedCatalog(catalog);
    applyCatalog(catalog);
  }

  const refresh = useCallback(async (silent = false) => {
    if (!silent) setRefreshing(true);
    try {
      const online = await hasApiConnection();
      setOffline(!online);
      setQueued(pendingCount());
      if (!online) {
        const cached = loadCachedCatalog();
        if (cached) applyCatalog(cached);
        if (!silent) {
          showDialog('Sin internet', 'Puedes seguir vendiendo. Las cuentas se suben solas cuando vuelva la red.');
        }
        return;
      }
      await fetchCatalog();
      try {
        setCashDay(await fetchCashDay());
      } catch {
        /* El fondo de caja es opcional; no frena nada. */
      }
      await flushSyncQueue();
      setQueued(pendingCount());
    } catch {
      const cached = loadCachedCatalog();
      if (cached) applyCatalog(cached);
      setOffline(true);
      if (!silent) showDialog('Sin internet', 'No se pudo actualizar. Sigues con los productos guardados en este teléfono.');
    } finally {
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      const cached = loadCachedCatalog();
      if (cached) applyCatalog(cached);
      setQueued(pendingCount());
      void refresh(true);
    }, [refresh]),
  );

  // El estado (En línea / Sin internet / por subir) se actualiza solo: al volver la red y cada rato.
  useEffect(() => {
    const tick = setInterval(() => {
      setQueued(pendingCount());
      if (offlineRef.current || pendingCount() > 0) void refresh(true);
    }, 15_000);
    const onOnline = () => void refresh(true);
    const onOffline = () => setOffline(true);
    if (Platform.OS === 'web') {
      globalThis.addEventListener?.('online', onOnline);
      globalThis.addEventListener?.('offline', onOffline);
    }
    return () => {
      clearInterval(tick);
      if (Platform.OS === 'web') {
        globalThis.removeEventListener?.('online', onOnline);
        globalThis.removeEventListener?.('offline', onOffline);
      }
    };
  }, [refresh]);

  const pinned = useMemo(() => products.filter((p) => p.isPinned), [products]);
  const visible = tab === FREQUENT ? pinned : products.filter((p) => p.categoryId === tab);
  // En Frecuentes, cada opción va directo (Taco de barbacoa · Dorado): un toque y listo.
  const tiles = useMemo(
    () =>
      visible.flatMap((product) =>
        tab === FREQUENT && product.options?.length
          ? product.options.map((option) => ({ key: `${product.id}:${option}`, product, option }))
          : [{ key: product.id, product, option: null as string | null }],
      ),
    [visible, tab],
  );
  const qtyByProduct = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of ticket.items) {
      if (item.productId) map.set(item.productId, (map.get(item.productId) ?? 0) + item.qty);
    }
    return map;
  }, [ticket.items]);
  const qtyByName = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of ticket.items) map.set(item.nameSnapshot, (map.get(item.nameSnapshot) ?? 0) + item.qty);
    return map;
  }, [ticket.items]);
  const count = ticket.items.reduce((sum, item) => sum + item.qty, 0);
  const pending = pendingKitchenQty(ticket);
  const columns = width >= 1024 ? 5 : width >= 760 ? 4 : width >= 520 ? 3 : 2;

  async function persistPin(product: CatalogProduct, isPinned: boolean) {
    setProducts((list) => list.map((item) => (item.id === product.id ? { ...item, isPinned } : item)));
    patchCachedPin(product.id, isPinned);
    try {
      await pinProduct(product.id, isPinned);
    } catch {
      showDialog('No se pudo guardar', 'Quedó marcado en este teléfono y se sube cuando haya red.');
    }
  }

  function askPin(product: CatalogProduct) {
    const next = !product.isPinned;
    showDialog(
      next ? 'Agregar a Frecuentes' : 'Quitar de Frecuentes',
      next
        ? `«${product.name}» va a aparecer primero, en Frecuentes.`
        : `«${product.name}» ya no aparecerá en Frecuentes.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: next ? 'Agregar' : 'Quitar', onPress: () => void persistPin(product, next) },
      ],
    );
  }

  function closeMenuThen(action: () => void) {
    setMenuOpen(false);
    setTimeout(action, Platform.OS === 'web' ? 0 : 250);
  }

  const status = offline
    ? { label: queued > 0 ? `Sin internet · ${queued} por subir` : 'Sin internet', tone: 'warning' as const }
    : queued > 0
      ? { label: `${queued} por subir`, tone: 'warning' as const }
      : { label: 'En línea', tone: 'success' as const };

  const fundLabel =
    cashDay === undefined
      ? 'Con cuánto efectivo empezaste'
      : !cashDay || cashDay.openedAutomatically
        ? 'Sin capturar · es opcional'
        : `Empezaste con ${formatMxn(cashDay.openingAmountCents)}`;

  return (
    <Screen
      padded={false}
      wide
      footer={
        count > 0 ? (
          <View
            style={[
              {
                paddingHorizontal: space[12],
                paddingTop: space[12],
                paddingBottom: space[12],
                backgroundColor: colors.background,
                borderTopWidth: 1,
                borderTopColor: colors.border,
              },
            ]}
          >
            <Pressable
              onPress={() => router.push('/confirm')}
              accessibilityRole="button"
              accessibilityLabel={`Ver pedido, ${count} artículos, ${formatMxn(ticket.totalCents)}`}
              style={({ pressed }) => [
                {
                  minHeight: 60,
                  borderRadius: radius.lg,
                  backgroundColor: pressed ? colors.brandPressed : colors.brand,
                  paddingHorizontal: space[12],
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: space[12],
                  transform: [{ scale: pressed ? 0.99 : 1 }],
                },
                elevation(2),
              ]}
            >
              <View
                style={{
                  minWidth: 36,
                  height: 36,
                  paddingHorizontal: 8,
                  borderRadius: 18,
                  backgroundColor: 'rgba(255,255,255,0.22)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={[{ color: colors.onBrand, fontSize: type.body, fontWeight: '800' }, tabular]}>{count}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.onBrand, fontSize: 17, fontWeight: '800' }}>
                  {ticket.dailyNumber != null ? `Cuenta #${ticket.dailyNumber}${ticket.tableLabel ? ` · ${ticket.tableLabel}` : ''}` : 'Ver pedido'}
                </Text>
                {pending > 0 && ticket.items.some((item) => item.sentQty > 0) ? (
                  <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: type.meta, fontWeight: '600' }}>
                    {pending} sin enviar a cocina
                  </Text>
                ) : null}
              </View>
              <Text style={[{ color: colors.onBrand, fontSize: 20, fontWeight: '800' }, tabular]}>
                {formatMxn(ticket.totalCents)}
              </Text>
            </Pressable>
          </View>
        ) : null
      }
    >
      {/* Encabezado */}
      <View
        style={{
          paddingHorizontal: space[16],
          paddingTop: space[8],
          paddingBottom: space[8],
          flexDirection: 'row',
          alignItems: 'center',
          gap: space[12],
        }}
      >
        <View style={{ flex: 1, gap: 4 }}>
          <Text numberOfLines={1} style={{ fontSize: type.heading, fontWeight: '800', letterSpacing: -0.3, color: colors.textPrimary }}>
            {branchName || 'Venta'}
          </Text>
          <Pill label={status.label} tone={status.tone} dot />
        </View>
        <Pressable
          onPress={() => router.push('/checks' as Href)}
          accessibilityRole="button"
          accessibilityLabel="Cuentas abiertas y cobradas"
          style={({ pressed }) => ({
            height: 40,
            paddingHorizontal: space[16],
            borderRadius: 20,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: pressed ? colors.surfaceSecondary : colors.surface,
            borderWidth: 1,
            borderColor: colors.border,
          })}
        >
          <Text style={{ color: colors.textPrimary, fontSize: type.secondary, fontWeight: '700' }}>Cuentas</Text>
        </Pressable>
        <IconButton glyph="⋯" label="Más opciones" onPress={() => setMenuOpen(true)} tone="surface" />
      </View>

      {/* Categorías */}
      {products.length > 0 ? (
        <View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ flexGrow: 0 }}
            contentContainerStyle={{ paddingHorizontal: space[16], paddingVertical: space[8], gap: space[8] }}
          >
            <CategoryTab label="★ Frecuentes" active={tab === FREQUENT} onPress={() => setTab(FREQUENT)} />
            {categories.map((c) => (
              <CategoryTab key={c.id} label={c.name} active={tab === c.id} onPress={() => setTab(c.id)} />
            ))}
          </ScrollView>
        </View>
      ) : null}

      {/* Productos */}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: space[12] - space[4],
          paddingTop: space[4],
          paddingBottom: space[16],
          flexDirection: 'row',
          flexWrap: 'wrap',
        }}
      >
        {products.length === 0 ? (
          <EmptyState
            glyph="🧾"
            title={refreshing ? 'Cargando productos…' : 'Aún no hay productos'}
            body="Agrégalos desde el panel web, en Productos. Luego toca ⋯ → Actualizar productos."
          />
        ) : visible.length === 0 ? (
          <EmptyState
            glyph={tab === FREQUENT ? '★' : '📦'}
            title={tab === FREQUENT ? 'Aún no hay frecuentes' : 'Esta categoría está vacía'}
            body={
              tab === FREQUENT
                ? 'Mantén presionado cualquier producto para ponerlo aquí y encontrarlo rápido.'
                : 'Agrega productos a esta categoría desde el panel web.'
            }
          />
        ) : (
          tiles.map(({ key, product: p, option }) => (
            <View key={key} style={{ width: `${100 / columns}%`, padding: space[4] }}>
              <ProductTile
                product={p}
                option={option}
                qty={option ? (qtyByName.get(`${p.name} · ${option}`) ?? 0) : (qtyByProduct.get(p.id) ?? 0)}
                onPress={() =>
                  option
                    ? addProductToTicket({ id: p.id, name: `${p.name} · ${option}`, priceCents: p.priceCents })
                    : p.options?.length
                      ? setChoosing(p)
                      : addProductToTicket({ id: p.id, name: p.name, priceCents: p.priceCents })
                }
                onLongPress={() => askPin(p)}
              />
            </View>
          ))
        )}
      </ScrollView>

      <OpenDayModal
        visible={askFund}
        currentCents={cashDay && !cashDay.openedAutomatically ? cashDay.openingAmountCents : null}
        onClose={() => setAskFund(false)}
        onOpened={() => {
          setAskFund(false);
          void fetchCashDay().then(setCashDay).catch(() => undefined);
        }}
      />

      <Sheet visible={choosing !== null} onClose={() => setChoosing(null)}>
        {choosing ? (
          <View style={{ gap: space[12] }}>
            <View style={{ gap: space[2] }}>
              <Text style={{ fontSize: type.heading, fontWeight: '800', color: colors.textPrimary }}>{choosing.name}</Text>
              <Text style={[{ fontSize: type.secondary, color: colors.textSecondary }, tabular]}>
                {formatMxn(choosing.priceCents)} · ¿cuál?
              </Text>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -space[4] }}>
              {(choosing.options ?? []).map((option) => (
                <View key={option} style={{ width: '50%', padding: space[4] }}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      addProductToTicket({
                        id: choosing.id,
                        name: `${choosing.name} · ${option}`,
                        priceCents: choosing.priceCents,
                      });
                      setChoosing(null);
                    }}
                    style={({ pressed }) => ({
                      minHeight: 64,
                      borderRadius: radius.lg,
                      borderWidth: 1,
                      borderColor: pressed ? colors.brand : colors.border,
                      backgroundColor: pressed ? colors.brandMuted : colors.surface,
                      alignItems: 'center',
                      justifyContent: 'center',
                      paddingHorizontal: space[8],
                    })}
                  >
                    <Text style={{ fontSize: type.body, fontWeight: '800', color: colors.textPrimary, textAlign: 'center' }}>
                      {option}
                    </Text>
                  </Pressable>
                </View>
              ))}
            </View>
          </View>
        ) : null}
      </Sheet>

      <Sheet visible={menuOpen} onClose={() => setMenuOpen(false)}>
        <View style={{ gap: space[6] }}>
          <MenuRow
            glyph="↻"
            label={refreshing ? 'Actualizando…' : 'Actualizar productos'}
            hint="Trae los cambios hechos en el panel"
            onPress={() => closeMenuThen(() => void refresh(false))}
          />
          <MenuRow glyph="$" label="Fondo de caja" hint={fundLabel} onPress={() => closeMenuThen(() => setAskFund(true))} />
          {Platform.OS !== 'web' ? (
            <MenuRow glyph="🖨" label="Impresora" hint="Bluetooth para tickets" onPress={() => closeMenuThen(() => router.push('/printer' as Href))} />
          ) : null}
          <MenuRow
            glyph="🧾"
            label="Vista de comanda"
            hint="Así se ve el ticket de cocina"
            onPress={() => closeMenuThen(() => router.push('/kitchen-preview' as Href))}
          />
          {isIosBrowser() && !isStandaloneWebApp() ? (
            <MenuRow
              glyph="⬆︎"
              label="Instalar en el iPhone"
              hint="Para abrirla como app, aun sin internet"
              onPress={() =>
                closeMenuThen(() =>
                  showDialog(
                    'Instalar Ordio',
                    'En Safari toca el botón Compartir (el cuadro con flecha ↑) y elige «Agregar a inicio». Ordio queda como una app en tu pantalla.',
                  ),
                )
              }
            />
          ) : null}
          {adminUrl ? (
            <MenuRow
              glyph="⚙︎"
              label="Administrar el negocio"
              hint="Ir al panel del dueño (pide contraseña)"
              onPress={() => closeMenuThen(() => openAdminPanel(adminUrl))}
            />
          ) : null}
          <MenuRow
            glyph="⎋"
            label="Salir de esta caja"
            hint="Para vincularla a otro negocio o sucursal"
            destructive
            onPress={() =>
              closeMenuThen(() =>
                confirmSignOut('Se borra la sesión de este teléfono. Para volver a vender, escribe otra vez el código de tu negocio.'),
              )
            }
          />
        </View>
      </Sheet>
    </Screen>
  );
}

function CategoryTab({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      style={({ pressed }) => ({
        height: 40,
        paddingHorizontal: space[16],
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: active ? colors.ink : pressed ? colors.surfaceSecondary : colors.surface,
        borderWidth: 1,
        borderColor: active ? colors.ink : colors.border,
      })}
    >
      <Text style={{ fontSize: type.secondary, fontWeight: '700', color: active ? colors.onInk : colors.textPrimary }}>{label}</Text>
    </Pressable>
  );
}

function ProductTile({
  product,
  option = null,
  qty,
  onPress,
  onLongPress,
}: {
  product: CatalogProduct;
  /** Frecuentes: esta opción ya elegida (Dorado, Medio…). */
  option?: string | null;
  qty: number;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const inTicket = qty > 0;
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={450}
      accessibilityRole="button"
      accessibilityLabel={`${product.name}${option ? ` ${option}` : ''}, ${formatMxn(product.priceCents)}${inTicket ? `, ${qty} en el pedido` : ''}`}
      style={({ pressed }) => [
        {
          minHeight: 92,
          backgroundColor: pressed ? colors.brandMuted : inTicket ? colors.brandSoft : colors.surface,
          borderWidth: inTicket ? 2 : 1,
          borderColor: pressed || inTicket ? colors.brand : colors.border,
          borderRadius: radius.lg,
          paddingHorizontal: inTicket ? space[12] - 1 : space[12],
          paddingVertical: inTicket ? space[12] - 1 : space[12],
          justifyContent: 'space-between',
          transform: [{ scale: pressed ? 0.97 : 1 }],
        },
        elevation(1),
      ]}
    >
      <Text numberOfLines={2} style={{ fontSize: 16, lineHeight: 20, fontWeight: '700', color: colors.textPrimary, paddingRight: inTicket ? 28 : 0 }}>
        {product.name}
      </Text>
      {option ? (
        <Text numberOfLines={1} style={{ fontSize: 18, lineHeight: 22, fontWeight: '800', color: colors.brand, marginTop: 2 }}>
          {option}
        </Text>
      ) : product.options?.length ? (
        <Text numberOfLines={1} style={{ fontSize: type.micro, fontWeight: '600', color: colors.textMuted, marginTop: 2 }}>
          {product.options.join(' · ')}
        </Text>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space[8] }}>
        <Text style={[{ fontSize: type.secondary, fontWeight: '700', color: colors.textSecondary }, tabular]}>
          {formatMxn(product.priceCents)}
        </Text>
        {product.isPinned ? <Text style={{ fontSize: 13, color: colors.brand }}>★</Text> : null}
      </View>
      {inTicket ? (
        <View
          style={{
            position: 'absolute',
            top: 8,
            right: 8,
            minWidth: 26,
            height: 26,
            paddingHorizontal: 6,
            borderRadius: 13,
            backgroundColor: colors.brand,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={[{ color: colors.onBrand, fontSize: type.meta, fontWeight: '800' }, tabular]}>{qty}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}
