#!/usr/bin/env node
/**
 * Da de alta un negocio con su menú usando la API (igual en local y en producción).
 *
 *   ORDIO_API=https://api-ordio.dogix.tech/api \
 *   ORDIO_ADMIN=<correo de plataforma> ORDIO_ADMIN_PASSWORD=<contraseña> \
 *   node scripts/alta-negocio.mjs scripts/negocios/el-toldito.json
 *
 * - ORDIO_ADMIN debe estar en PLATFORM_ADMIN_EMAILS del servidor.
 * - Contraseña del dueño: "password" del archivo, o una nueva que se imprime al final.
 * - Si el negocio ya existe y el archivo trae "password", solo agrega lo que falte (no duplica).
 */
import { readFileSync } from 'node:fs';
import { randomInt } from 'node:crypto';

const API = (process.env.ORDIO_API ?? 'http://localhost:3001/api').replace(/\/$/, '');
const file = process.argv[2];
if (!file || !process.env.ORDIO_ADMIN || !process.env.ORDIO_ADMIN_PASSWORD) {
  console.error('Uso: ORDIO_ADMIN=... ORDIO_ADMIN_PASSWORD=... [ORDIO_API=...] node scripts/alta-negocio.mjs <negocio.json>');
  process.exit(1);
}
const spec = JSON.parse(readFileSync(file, 'utf8'));

async function call(path, { token, method = 'GET', body } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${data?.message ?? text}`);
  return data;
}

const login = (identifier, password) =>
  call('/auth/admin/login', { method: 'POST', body: { identifier, password } }).then((d) => d.accessToken);

const platformToken = await login(process.env.ORDIO_ADMIN, process.env.ORDIO_ADMIN_PASSWORD);
const existing = (await call('/platform/businesses', { token: platformToken })).find(
  (b) => b.name.trim().toLowerCase() === spec.name.trim().toLowerCase(),
);

const slug = spec.name
  .toLowerCase()
  .normalize('NFD')
  .replace(/[^a-z]/g, '')
  .slice(0, 10);
const password = spec.password ?? `${slug}-${randomInt(1000, 10000)}`;
let code = existing?.activationCodes;

if (existing) {
  if (!spec.password) {
    console.log(`• ${spec.name} ya existe. Pon "password" en el archivo para completar su menú.`);
    process.exit(0);
  }
  console.log(`• ${spec.name} ya existe: se completa el menú.`);
} else {
  const created = await call('/platform/businesses', {
    token: platformToken,
    method: 'POST',
    body: {
      name: spec.name,
      businessType: spec.businessType ?? 'otro',
      ownerName: spec.ownerName ?? spec.name,
      ownerEmail: spec.ownerEmail ?? null,
      password,
      activationCode: spec.activationCode ?? null,
      starterCategories: false,
    },
  });
  code = created.branch.activationCode;
  console.log(`✓ Negocio creado: ${spec.name}`);
}

// Como el dueño: dirección, categorías y productos.
const token = await login(spec.name, password);
const [branch] = await call('/admin/branches', { token });
if (spec.address) {
  await call(`/admin/branches/${branch.id}`, {
    token,
    method: 'PUT',
    body: { name: branch.name, activationCode: branch.activationCode, address: spec.address },
  });
}

const categories = await call(`/admin/categories?branchId=${branch.id}`, { token });
const products = await call(`/admin/products?branchId=${branch.id}`, { token });
const pinned = new Set(spec.pinned ?? []);
let added = 0;

for (const [catIndex, cat] of (spec.categories ?? []).entries()) {
  let category = categories.find((c) => c.name === cat.name);
  category ??= await call(`/admin/categories?branchId=${branch.id}`, {
    token,
    method: 'POST',
    body: { name: cat.name, sortOrder: catIndex },
  });
  for (const [index, p] of (cat.products ?? []).entries()) {
    if (products.some((row) => row.name === p.name)) continue;
    await call(`/admin/products?branchId=${branch.id}`, {
      token,
      method: 'POST',
      body: {
        categoryId: category.id,
        name: p.name,
        priceCents: Math.round(p.price * 100),
        sortOrder: index,
        isPinned: pinned.has(p.name),
        options: p.options ?? null,
      },
    });
    added++;
  }
}

console.log(`  ${added} productos nuevos en ${(spec.categories ?? []).length} categorías`);
console.log(`  Panel:        entra con «${spec.name}»${spec.ownerEmail ? ` o ${spec.ownerEmail}` : ''}`);
console.log(`  Contraseña:   ${password}`);
console.log(`  Código caja:  ${code}`);
