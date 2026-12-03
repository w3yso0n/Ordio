import { Platform } from 'react-native';
import { showDialog } from '../ui/dialog';
import { BluetoothPrinterService } from './bluetooth-printer';
import { MockPrinterService } from './mock-printer';
import type { PrinterService, PrintResult } from '@ordio/shared';

export function createPrinterService(): PrinterService {
  if (Platform.OS === 'web') return new MockPrinterService();
  return new BluetoothPrinterService();
}

export const printer = createPrinterService();

export async function tryPrint(task: () => Promise<PrintResult | void>): Promise<void> {
  try {
    const result = await task();
    if (result && 'ok' in result && result.ok === false && result.error) {
      showDialog('No se imprimió', result.error);
    }
  } catch (err) {
    showDialog('No se imprimió', (err as Error).message || 'Revisa la impresora Bluetooth.');
  }
}
