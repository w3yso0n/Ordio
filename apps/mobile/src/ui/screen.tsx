import { type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, contentMaxWidth, space } from '../theme';

type Props = {
  children: ReactNode;
  footer?: ReactNode;
  padded?: boolean;
  /** Deja el contenido a todo lo ancho (por ejemplo, la cuadrícula de productos en iPad). */
  wide?: boolean;
};

export function Screen({ children, footer, padded = true, wide = false }: Props) {
  const column = {
    flex: 1,
    width: '100%' as const,
    maxWidth: wide ? undefined : contentMaxWidth,
    alignSelf: 'center' as const,
  };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top', 'bottom', 'left', 'right']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[column, { padding: padded ? space[20] : 0 }]}>{children}</View>
        {footer ? <View style={{ width: '100%', maxWidth: wide ? undefined : contentMaxWidth, alignSelf: 'center' }}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
