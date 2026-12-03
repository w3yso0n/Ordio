import { useState } from 'react';
import { Text, TextInput, View, type TextInputProps } from 'react-native';
import { colors, radius, space, type } from '../theme';

type Props = TextInputProps & {
  label: string;
  error?: string;
  hint?: string;
  /** Texto fijo a la izquierda, por ejemplo "$". */
  prefix?: string;
  /** Campo grande (importes, códigos). */
  big?: boolean;
};

export function Field({ label, error, hint, prefix, big, style, onFocus, onBlur, ...rest }: Props) {
  const [focused, setFocused] = useState(false);
  const borderColor = error ? colors.danger : focused ? colors.brand : colors.border;
  return (
    <View style={{ gap: space[8] }}>
      <Text style={{ fontSize: type.secondary, fontWeight: '600', color: colors.textSecondary }}>{label}</Text>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          minHeight: big ? 64 : 54,
          borderWidth: focused ? 2 : 1,
          borderColor,
          backgroundColor: colors.surface,
          borderRadius: radius.lg,
          paddingHorizontal: focused ? space[16] - 1 : space[16],
          gap: space[8],
        }}
      >
        {prefix ? (
          <Text style={{ fontSize: big ? 24 : type.body, fontWeight: '700', color: colors.textMuted }}>{prefix}</Text>
        ) : null}
        <TextInput
          placeholderTextColor={colors.textMuted}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[
            {
              flex: 1,
              minHeight: big ? 60 : 50,
              // 16px o más: Safari en iPhone no hace zoom al tocar el campo.
              fontSize: big ? 26 : 17,
              fontWeight: big ? '700' : '500',
              color: colors.textPrimary,
              outlineStyle: 'none',
            } as object,
            style,
          ]}
          {...rest}
        />
      </View>
      {error ? (
        <Text style={{ color: colors.danger, fontSize: type.meta, fontWeight: '600' }}>{error}</Text>
      ) : hint ? (
        <Text style={{ color: colors.textMuted, fontSize: type.meta }}>{hint}</Text>
      ) : null}
    </View>
  );
}
