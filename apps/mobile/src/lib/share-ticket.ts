import { Platform, Share } from 'react-native';
import { receiptSlipPlainLines, type ReceiptPayload } from '@ordio/shared';

/** ¿Se puede ofrecer "Compartir ticket"? En iPhone/Android siempre; en navegador si soporta compartir o copiar. */
export function canShareTicket() {
  if (Platform.OS !== 'web') return true;
  const nav = globalThis.navigator as Navigator | undefined;
  return Boolean(nav?.share || nav?.clipboard);
}

/**
 * Manda el ticket como texto (WhatsApp, mensaje, correo…). Es la forma de "dar el ticket"
 * cuando no hay impresora, por ejemplo en la versión web del iPhone.
 * Devuelve 'copied' si el navegador solo pudo copiarlo al portapapeles.
 */
export async function shareReceipt(payload: ReceiptPayload): Promise<'shared' | 'copied' | 'cancelled'> {
  const text = receiptSlipPlainLines(payload).join('\n');
  const title = payload.dailyNumber != null ? `Ticket #${payload.dailyNumber}` : 'Ticket';
  if (Platform.OS !== 'web') {
    const result = await Share.share({ title, message: text });
    return result.action === Share.dismissedAction ? 'cancelled' : 'shared';
  }
  const nav = globalThis.navigator as Navigator;
  if (nav.share) {
    try {
      await nav.share({ title, text });
      return 'shared';
    } catch {
      return 'cancelled';
    }
  }
  await nav.clipboard.writeText(text);
  return 'copied';
}
