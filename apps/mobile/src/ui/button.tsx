import { Pressable, Text, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radius, space, tabular, type } from '../theme';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'ink';

type Props = PressableProps & {
  label: string;
  variant?: Variant;
  /** Texto a la derecha del botón, por ejemplo un importe. */
  trailing?: string;
  size?: 'md' | 'lg';
  style?: StyleProp<ViewStyle>;
};

const tones: Record<Variant, { bg: string; bgPressed: string; fg: string; border?: string }> = {
  primary: { bg: colors.brand, bgPressed: colors.brandPressed, fg: colors.onBrand },
  ink: { bg: colors.ink, bgPressed: '#000000', fg: colors.onInk },
  secondary: {
    bg: colors.surface,
    bgPressed: colors.surfaceSecondary,
    fg: colors.textPrimary,
    border: colors.border,
  },
  ghost: { bg: 'transparent', bgPressed: colors.surfaceSecondary, fg: colors.textSecondary },
  danger: { bg: colors.danger, bgPressed: '#931B16', fg: colors.onBrand },
};

export function Button({ label, variant = 'primary', trailing, size = 'md', style, disabled, ...rest }: Props) {
  const tone = tones[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={trailing ? `${label}, ${trailing}` : label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      style={({ pressed }) => [
        {
          minHeight: size === 'lg' ? 60 : 52,
          borderRadius: radius.lg,
          paddingHorizontal: space[20],
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: trailing ? 'space-between' : 'center',
          gap: space[12],
          backgroundColor: pressed ? tone.bgPressed : tone.bg,
          borderWidth: tone.border ? 1 : 0,
          borderColor: tone.border,
          opacity: disabled ? 0.45 : 1,
          transform: [{ scale: pressed && !disabled ? 0.985 : 1 }],
        },
        style,
      ]}
      {...rest}
    >
      <Text style={{ color: tone.fg, fontSize: size === 'lg' ? 17 : type.body, fontWeight: '700', letterSpacing: 0.2 }}>
        {label}
      </Text>
      {trailing ? (
        <View>
          <Text style={[{ color: tone.fg, fontSize: size === 'lg' ? 18 : type.body, fontWeight: '800' }, tabular]}>
            {trailing}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}
