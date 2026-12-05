import { showDialog } from '../ui/dialog';
import { voidOrder } from './orders-api';
import { peekTicket, startNewTicket } from './ticket-store';

type CheckToDelete = {
  id: string;
  dailyNumber: number | null;
  /** Algo de la cuenta ya salió a cocina. */
  hasSent: boolean;
};

/**
 * Pregunta y elimina de verdad una cuenta abierta (en el servidor y en el teléfono).
 * Lo que ya salió a cocina no se elimina desde la caja: lo anula el dueño o un admin en el panel.
 */
export function confirmDeleteCheck(check: CheckToDelete, onDeleted: () => void) {
  const label = `#${check.dailyNumber ?? '—'}`;
  if (check.hasSent) {
    showDialog(
      'Ya está en cocina',
      `La cuenta ${label} ya tiene productos en cocina, así que no se puede eliminar desde la caja.

Si fue un error, el dueño o un admin la anula en el panel: Caja → Anular.`,
    );
    return;
  }
  showDialog('¿Eliminar la cuenta?', `La cuenta ${label} y sus productos se borran y ya no salen en Cuentas.`, [
    { text: 'No eliminar', style: 'cancel' },
    {
      text: 'Eliminar cuenta',
      style: 'destructive',
      onPress: () => {
        void voidOrder(check.id)
          .then(() => {
            if (peekTicket().id === check.id) startNewTicket();
            onDeleted();
          })
          .catch((err: Error) => showDialog('No se pudo eliminar la cuenta', err.message));
      },
    },
  ]);
}
