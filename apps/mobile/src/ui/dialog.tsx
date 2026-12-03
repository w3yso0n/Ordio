import { useSyncExternalStore } from 'react';
import { Alert, Modal, Platform, Pressable, Text, View } from 'react-native';
import { colors, radius, space, type } from '../theme';

export type DialogButton = {
  text: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
};

type DialogState = { title: string; message?: string; buttons: DialogButton[] } | null;

let current: DialogState = null;
const listeners = new Set<() => void>();

function set(next: DialogState) {
  current = next;
  listeners.forEach((listener) => listener());
}

/**
 * Reemplazo de `Alert.alert` que también funciona en navegador.
 * En iOS/Android usa el diálogo nativo; en web lo pinta `<DialogHost />`.
 */
export function showDialog(title: string, message?: string, buttons?: DialogButton[]) {
  const list = buttons?.length ? buttons : [{ text: 'Entendido' }];
  if (Platform.OS !== 'web') {
    Alert.alert(title, message, list);
    return;
  }
  set({ title, message, buttons: list });
}

function useDialog() {
  return useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    () => current,
    () => current,
  );
}

/** Se monta una sola vez en el layout raíz. En nativo no pinta nada. */
export function DialogHost() {
  const dialog = useDialog();
  if (Platform.OS !== 'web' || !dialog) return null;

  const cancel = dialog.buttons.find((b) => b.style === 'cancel');
  const close = (button?: DialogButton) => {
    set(null);
    button?.onPress?.();
  };
  // Acción principal a la derecha / abajo, como en iOS.
  const ordered = [...dialog.buttons].sort((a, b) => Number(a.style !== 'cancel') - Number(b.style !== 'cancel'));
  const stacked = ordered.length > 2;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => close(cancel)}>
      <Pressable
        onPress={() => close(cancel)}
        style={{
          flex: 1,
          backgroundColor: 'rgba(25,26,24,0.5)',
          alignItems: 'center',
          justifyContent: 'center',
          padding: space[24],
        }}
      >
        <Pressable
          onPress={(event) => event.stopPropagation()}
          accessibilityRole="alert"
          style={{
            width: '100%',
            maxWidth: 360,
            backgroundColor: colors.surface,
            borderRadius: radius.xl,
            padding: space[20],
            gap: space[16],
            shadowColor: '#000',
            shadowOpacity: 0.18,
            shadowRadius: 24,
            shadowOffset: { width: 0, height: 12 },
          }}
        >
          <View style={{ gap: space[8] }}>
            <Text style={{ fontSize: type.title, fontWeight: '700', color: colors.textPrimary }}>{dialog.title}</Text>
            {dialog.message ? (
              <Text style={{ fontSize: type.secondary, lineHeight: 20, color: colors.textSecondary }}>{dialog.message}</Text>
            ) : null}
          </View>
          <View style={{ flexDirection: stacked ? 'column' : 'row', gap: space[8] }}>
            {ordered.map((button) => {
              const destructive = button.style === 'destructive';
              const isCancel = button.style === 'cancel';
              const primary = !isCancel;
              const bg = destructive ? colors.danger : primary ? colors.brand : colors.surfaceSecondary;
              const bgPressed = destructive ? '#931B16' : primary ? colors.brandPressed : colors.border;
              return (
                <Pressable
                  key={button.text}
                  onPress={() => close(button)}
                  accessibilityRole="button"
                  style={({ pressed }) => ({
                    flex: stacked ? undefined : 1,
                    minHeight: 48,
                    borderRadius: radius.md,
                    alignItems: 'center',
                    justifyContent: 'center',
                    paddingHorizontal: space[16],
                    backgroundColor: pressed ? bgPressed : bg,
                  })}
                >
                  <Text
                    style={{
                      fontSize: type.body,
                      fontWeight: '700',
                      color: primary ? colors.onBrand : colors.textPrimary,
                    }}
                  >
                    {button.text}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
