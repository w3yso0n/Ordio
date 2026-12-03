#!/usr/bin/env node
/**
 * Build de la Caja para navegador (iPhone).
 *
 *   pnpm build:web           → exporta a dist-web/ y genera dist-web/sw.js
 *
 * Sube el contenido de dist-web/ a cualquier hosting estático con HTTPS (Vercel, Netlify,
 * Cloudflare Pages, Nginx…). Todas las rutas deben responder con index.html (SPA).
 */
const { execSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const out = path.join(root, 'dist-web');

// En Windows Metro falla si la letra de unidad viene en minúscula (c:\ vs C:\).
const cwd = process.platform === 'win32' ? root.replace(/^[a-z]:/, (d) => d.toUpperCase()) : root;

fs.rmSync(out, { recursive: true, force: true });
execSync('npx expo export -p web --output-dir dist-web', { cwd, stdio: 'inherit', env: process.env });

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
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
  .replace('__PRECACHE__', JSON.stringify(['/', ...precache], null, 2));
fs.writeFileSync(path.join(out, 'sw.js'), sw);

// Configuración lista para Vercel / Netlify: toda ruta cae en index.html y sw.js nunca se cachea.
fs.writeFileSync(
  path.join(out, 'vercel.json'),
  JSON.stringify(
    {
      rewrites: [{ source: '/((?!_expo|icons|assets|sw.js|manifest.json|favicon.ico).*)', destination: '/index.html' }],
      headers: [
        { source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache' }] },
        { source: '/_expo/static/(.*)', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
      ],
    },
    null,
    2,
  ) + '\n',
);
fs.writeFileSync(
  path.join(out, '_redirects'),
  '/*    /index.html   200\n',
);
fs.writeFileSync(
  path.join(out, '_headers'),
  '/sw.js\n  Cache-Control: no-cache\n/_expo/static/*\n  Cache-Control: public, max-age=31536000, immutable\n',
);

console.log(`\n✓ Caja web lista en dist-web/ (service worker ${version}, ${precache.length} archivos para uso sin red)`);
