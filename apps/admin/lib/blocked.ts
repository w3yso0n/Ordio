import { showNotice } from '@/components/confirm-dialog';

/** Acción que no se puede hacer: deja el mensaje en la página y lo avisa con el diálogo del panel. */
export function showBlocked(message: string, setError: (msg: string) => void) {
  setError(message);
  void showNotice('No se puede', message);
}
