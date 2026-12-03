/**
 * Construye la Caja web (apps/mobile, Expo web) y la copia a public/caja,
 * así el panel la sirve en /caja (ej. https://ordio.dogix.tech/caja). Corre antes de `next build`.
 *
 * Si la Caja no se puede construir, el panel se construye igual (con aviso) para no tumbar el despliegue.
 */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const admin = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repo = path.resolve(admin, '../..');
const mobile = path.join(repo, 'apps/mobile');
const target = path.join(admin, 'public/caja');

if (process.env.SKIP_CAJA_BUILD === '1') {
  console.log('[caja] SKIP_CAJA_BUILD=1: no se construye la Caja web.');
  process.exit(0);
}

try {
  execSync('pnpm --filter @ordio/shared build', { cwd: repo, stdio: 'inherit' });
  execSync('node scripts/build-web.js', { cwd: mobile, stdio: 'inherit' });
  fs.rmSync(target, { recursive: true, force: true });
  fs.cpSync(path.join(mobile, 'dist-web'), target, { recursive: true });
  console.log('[caja] Caja web copiada a public/caja');
} catch (err) {
  console.warn('\n[caja] AVISO: no se pudo construir la Caja web; el panel se construye sin /caja.\n', err?.message ?? err);
}
