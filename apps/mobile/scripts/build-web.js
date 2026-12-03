#!/usr/bin/env node
/**
 * Build de la Caja para navegador (iPhone).
 *
 *   pnpm build:web           → exporta a dist-web/ y genera dist-web/sw.js
 *
 * Se publica dentro del panel en la subruta de app.json (experiments.baseUrl, hoy /caja):
 * `pnpm --filter @ordio/admin build` la construye y la copia a apps/admin/public/caja.
 */
const { execSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const out = path.join(root, 'dist-web');

// En Windows Metro falla si la letra de unidad viene en minúscula (c:\ vs C:\).
const cwd = process.platform === 'win32' ? root.replace(/^[a-z]:/, (d) => d.toUpperCase()) : root;

// Subruta donde se publica (app.json → experiments.baseUrl), ej. /caja en https://ordio.dogix.tech/caja.
const BASE = String(require('../app.json').expo?.experiments?.baseUrl ?? '').replace(/\/$/, '');

fs.rmSync(out, { recursive: true, force: true });
execSync('npx expo export -p web --output-dir dist-web', { cwd, stdio: 'inherit', env: process.env });

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

// El index.html y el manifest de public/ usan rutas desde la raíz: se les antepone la subruta.
if (BASE) {
  const prefixed = new RegExp(`(href|src)="/(?!/)(?!${BASE.slice(1)}/)`, 'g');
  for (const file of walk(out).filter((f) => f.endsWith('.html'))) {
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(prefixed, (_m, attr) => `${attr}="${BASE}/`));
  }
  const manifestPath = path.join(out, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  manifest.start_url = `${BASE}/`;
  manifest.scope = `${BASE}/`;
  manifest.icons = (manifest.icons ?? []).map((icon) => ({
    ...icon,
    src: icon.src.startsWith('/') ? BASE + icon.src : icon.src,
  }));
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
}

const files = walk(out)
  .map((file) => '/' + path.relative(out, file).split(path.sep).join('/'))
  .filter((url) => url !== '/sw.js' && url !== '/metadata.json');

// Se guarda todo lo necesario para abrir sin red. Las imágenes de la plantilla de Expo
// (/assets/…) se guardan solo si alguna pantalla las pide.
const precache = files.filter(
  (url) =>
    url === '/index.html' ||
    url === '/manifest.json' ||
    url === '/favicon.ico' ||
    url.startsWith('/icons/') ||
    url.startsWith('/_expo/static/'),
);

const hash = crypto.createHash('sha256');
for (const url of precache.sort()) hash.update(url).update(fs.readFileSync(path.join(out, url)));
const version = hash.digest('hex').slice(0, 12);

const template = fs.readFileSync(path.join(__dirname, 'sw-template.js'), 'utf8');
const sw = template
  .replace('__VERSION__', version)
  .replace('__BASE__', BASE)
  .replace('__PRECACHE__', JSON.stringify([`${BASE}/`, ...precache.map((url) => BASE + url)], null, 2));
fs.writeFileSync(path.join(out, 'sw.js'), sw);

console.log(`\n✓ Caja web lista en dist-web/ para ${BASE || '/'} (service worker ${version}, ${precache.length} archivos para uso sin red)`);
