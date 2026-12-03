import { type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, Text, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, elevation, radius, space, type } from '../theme';

/** Botón redondo para el encabezado. El ícono es texto (sin dependencias de fuentes). */
export function IconButton({
  glyph,
  label,
  onPress,
  disabled,
  tone = 'plain',
}: {
  glyph: string;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: 'plain' | 'surface';
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? colors.surfaceSunken : tone === 'surface' ? colors.surface : colors.surfaceSecondary,
        borderWidth: tone === 'surface' ? 1 : 0,
        borderColor: colors.border,
        opacity: disabled ? 0.5 : 1,
      })}
    >
      <Text style={{ fontSize: 18, lineHeight: 20, fontWeight: '700', color: colors.textPrimary }}>{glyph}</Text>
    </Pressable>
  );
}

/** Encabezado de pantalla: volver, título y acciones. */
export function ScreenHeader({
  title,
  subtitle,
  backLabel,
  onBack,
  right,
}: {
  title: string;
  subtitle?: string;
  backLabel?: string;
  onBack?: () => void;
  right?: ReactNode;
}) {
  return (
    <View style={{ gap: space[12] }}>
      {onBack ? (
        <Pressable
          onPress={onBack}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={`Volver a ${backLabel ?? 'la pantalla anterior'}`}
          style={({ pressed }) => ({
            alignSelf: 'flex-start',
            flexDirection: 'row',
            alignItems: 'center',
            gap: space[6],
            paddingVertical: space[6],
            paddingRight: space[12],
            paddingLeft: space[8],
            marginLeft: -space[8],
            borderRadius: radius.pill,
            backgroundColor: pressed ? colors.surfaceSecondary : 'transparent',
          })}
        >
          <Text style={{ fontSize: 18, lineHeight: 20, fontWeight: '700', color: colors.brand }}>‹</Text>
          <Text style={{ fontSize: type.secondary, fontWeight: '700', color: colors.brand }}>{backLabel ?? 'Volver'}</Text>
        </Pressable>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: space[12] }}>
        <View style={{ flex: 1, gap: space[4] }}>
          <Text style={{ fontSize: type.screen, fontWeight: '800', letterSpacing: -0.5, color: colors.textPrimary }}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={{ fontSize: type.secondary, lineHeight: 20, color: colors.textSecondary }}>{subtitle}</Text>
          ) : null}
        </View>
        {right}
      </View>
    </View>
  );
}

type Tone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger';

const toneColors: Record<Tone, { bg: string; fg: string; dot: string }> = {
  neutral: { bg: colors.surfaceSecondary, fg: colors.textSecondary, dot: colors.textMuted },
  brand: { bg: colors.brandMuted, fg: colors.brandPressed, dot: colors.brand },
  success: { bg: colors.successMuted, fg: colors.success, dot: colors.success },
  warning: { bg: colors.warningMuted, fg: colors.warning, dot: colors.warning },
  danger: { bg: colors.dangerMuted, fg: colors.danger, dot: colors.danger },
};

/** Etiqueta pequeña de estado (En línea, Sin red, 2 en cocina…). */
export function Pill({ label, tone = 'neutral', dot = false }: { label: string; tone?: Tone; dot?: boolean }) {
  const c = toneColors[tone];
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[6],
        alignSelf: 'flex-start',
        paddingHorizontal: space[8],
        paddingVertical: 3,
        borderRadius: radius.pill,
        backgroundColor: c.bg,
      }}
    >
      {dot ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c.dot }} /> : null}
      <Text style={{ fontSize: type.micro, fontWeight: '700', letterSpacing: 0.2, color: c.fg }}>{label}</Text>
    </View>
  );
}

/** Aviso dentro de la pantalla, con acción opcional a la derecha. */
export function Notice({
  title,
  body,
  tone = 'warning',
  actionLabel,
  onPress,
  style,
}: {
  title: string;
  body?: string;
  tone?: Tone;
  actionLabel?: string;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const c = toneColors[tone];
  const content = (
    <>
      <View style={{ width: 4, alignSelf: 'stretch', borderRadius: 2, backgroundColor: c.dot }} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontSize: type.secondary, fontWeight: '700', color: colors.textPrimary }}>{title}</Text>
        {body ? <Text style={{ fontSize: type.meta, lineHeight: 17, color: colors.textSecondary }}>{body}</Text> : null}
      </View>
      {actionLabel ? (
        <View style={{ paddingHorizontal: space[12], paddingVertical: space[8], borderRadius: radius.md, backgroundColor: c.dot }}>
          <Text style={{ fontSize: type.meta, fontWeight: '800', color: colors.onBrand }}>{actionLabel}</Text>
        </View>
      ) : null}
    </>
  );
  const base: ViewStyle = {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[12],
    padding: space[12],
    borderRadius: radius.lg,
    backgroundColor: c.bg,
  };
  if (!onPress) return <View style={[base, style]}>{content}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [base, { opacity: pressed ? 0.85 : 1 }, style]}
    >
      {content}
    </Pressable>
  );
}

/** Rótulo de sección en mayúsculas. */
export function SectionLabel({ children }: { children: string }) {
  return (
    <Text style={{ fontSize: type.micro, fontWeight: '800', letterSpacing: 1.2, color: colors.textMuted }}>
      {children.toUpperCase()}
    </Text>
  );
}

/** Estado vacío centrado. */
export function EmptyState({ title, body, glyph }: { title: string; body?: string; glyph?: string }) {
  return (
    <View style={{ width: '100%', paddingVertical: space[40], paddingHorizontal: space[24], alignItems: 'center', gap: space[8] }}>
      {glyph ? (
        <View
          style={{
            width: 56,
            height: 56,
            borderRadius: 28,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.surfaceSecondary,
            marginBottom: space[4],
          }}
        >
          <Text style={{ fontSize: 24 }}>{glyph}</Text>
        </View>
      ) : null}
      <Text style={{ fontSize: type.title, fontWeight: '700', color: colors.textPrimary, textAlign: 'center' }}>{title}</Text>
      {body ? (
        <Text style={{ fontSize: type.secondary, lineHeight: 20, color: colors.textSecondary, textAlign: 'center', maxWidth: 320 }}>
          {body}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * Hoja que sube desde abajo (en iPad / computadora se muestra centrada).
 * `onClose` se llama al tocar fuera; pasa `dismissable={false}` mientras algo está en curso.
 */
export function Sheet({
  visible,
  onClose,
  dismissable = true,
  children,
  scroll = false,
  footer,
}: {
  visible: boolean;
  onClose: () => void;
  dismissable?: boolean;
  children: ReactNode;
  scroll?: boolean;
  /** Acciones fijas abajo: siempre visibles aunque el contenido haga scroll. */
  footer?: ReactNode;
}) {
  const { width } = useWindowDimensions();
  const centered = width >= 720;
  const body = scroll ? (
    <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: space[16] }} showsVerticalScrollIndicator={false}>
      {children}
    </ScrollView>
  ) : (
    children
  );
  return (
    <Modal visible={visible} animationType={centered ? 'fade' : 'slide'} transparent onRequestClose={dismissable ? onClose : () => {}}>
      <Pressable
        style={{
          flex: 1,
          backgroundColor: colors.scrim,
          justifyContent: centered ? 'center' : 'flex-end',
          alignItems: 'center',
          padding: centered ? space[24] : 0,
        }}
        onPress={dismissable ? onClose : undefined}
        accessibilityLabel="Cerrar"
      >
        <Pressable
          onPress={(event) => event.stopPropagation()}
          style={[
            {
              width: '100%',
              maxWidth: centered ? 480 : undefined,
              maxHeight: '90%',
              backgroundColor: colors.background,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              borderBottomLeftRadius: centered ? 24 : 0,
              borderBottomRightRadius: centered ? 24 : 0,
            },
            elevation(3),
          ]}
        >
          <SafeAreaView edges={centered ? [] : ['bottom']} style={{ flexShrink: 1 }}>
            <View style={{ padding: space[20], paddingTop: space[12], gap: space[16], flexShrink: 1 }}>
              <View style={{ alignItems: 'center' }}>
                <View style={{ width: 36, height: 5, borderRadius: 3, backgroundColor: colors.borderStrong }} />
              </View>
              {body}
              {footer ? <View style={{ gap: space[8], paddingTop: space[4] }}>{footer}</View> : null}
            </View>
          </SafeAreaView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** Fila de menú dentro de una hoja. */
export function MenuRow({
  glyph,
  label,
  hint,
  onPress,
  destructive,
}: {
  glyph: string;
  label: string;
  hint?: string;
  onPress: () => void;
  destructive?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[12],
        minHeight: 56,
        paddingHorizontal: space[12],
        borderRadius: radius.lg,
        backgroundColor: pressed ? colors.surfaceSecondary : colors.surface,
      })}
    >
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: radius.md,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: destructive ? colors.dangerMuted : colors.surfaceSecondary,
        }}
      >
        <Text style={{ fontSize: 17, color: destructive ? colors.danger : colors.textPrimary }}>{glyph}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: type.body, fontWeight: '600', color: destructive ? colors.danger : colors.textPrimary }}>
          {label}
        </Text>
        {hint ? <Text style={{ fontSize: type.meta, color: colors.textMuted, marginTop: 1 }}>{hint}</Text> : null}
      </View>
    </Pressable>
  );
}

/** Logo de Ordio (ícono de la app). */
export function BrandMark({ size = 56 }: { size?: number }) {
  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: size * 0.26,
          backgroundColor: colors.brand,
          alignItems: 'center',
          justifyContent: 'center',
        },
        elevation(2),
      ]}
    >
      <Text style={{ fontSize: size * 0.46, fontWeight: '900', color: colors.onBrand, letterSpacing: -1 }}>o</Text>
    </View>
  );
}
