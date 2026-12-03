/**
 * Alta de negocios con su menú directo en la base (la de DATABASE_ADMIN_URL del .env).
 *
 *   pnpm alta-negocio scripts/negocios/el-toldito.json scripts/negocios/ampelios.json
 *   pnpm alta-negocio --dry-run scripts/negocios/el-toldito.json   # prueba todo y deshace
 *
 * Usa la misma lógica que el panel de plataforma (BusinessService). Cada negocio va en su
 * propia transacción: si algo falla, de ese negocio no queda nada. Si el nombre ya existe, lo salta.
 * Imprime la contraseña del dueño y el código de la caja.
 */
import { readFileSync } from 'fs';
import { randomInt, randomUUID } from 'crypto';
import { resolve } from 'path';
import dataSource from './data-source';
import { tenantAls } from '../tenant/tenant-context';
import { BusinessService } from '../business/business.service';
import { Branch, Category, Product } from '../entities';

type Spec = {
  name: string;
  businessType?: string;
  ownerName?: string;
  ownerEmail?: string | null;
  password?: string;
  activationCode?: string;
  address?: string;
  categories?: Array<{
    name: string;
    products?: Array<{ name: string; price: number; options?: string[] }>;
  }>;
  pinned?: string[];
};

function newPassword(name: string) {
  const slug = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z]/g, '')
    .slice(0, 10);
  return `${slug}-${randomInt(1000, 10000)}`;
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const files = args.filter((a) => !a.startsWith('--'));
  if (files.length === 0) {
    console.error('Uso: pnpm alta-negocio [--dry-run] <negocio.json> [...]');
    process.exit(1);
  }

  await dataSource.initialize();
  const host = new URL(process.env.DATABASE_ADMIN_URL ?? 'postgres://x').hostname;
  console.log(`Base: ${host}${dryRun ? '  (PRUEBA: no se guarda nada)' : ''}\n`);
  const service = new BusinessService();

  for (const file of files) {
    const spec = JSON.parse(readFileSync(resolve(file), 'utf8')) as Spec;
    const qr = dataSource.createQueryRunner();
    await qr.connect();
    await qr.startTransaction();
    try {
      const taken = (await qr.query(`SELECT business_name_taken($1, NULL) AS taken`, [spec.name])) as Array<{
        taken: boolean;
      }>;
      if (taken[0]?.taken) {
        console.log(`• ${spec.name}: ya existe, no se toca.\n`);
        await qr.rollbackTransaction();
        continue;
      }

      const password = spec.password ?? newPassword(spec.name);
      const summary = await tenantAls.run(qr, async () => {
        const created = await service.createBusinessUnchecked(
          {
            name: spec.name,
            businessType: spec.businessType ?? null,
            ownerName: spec.ownerName ?? spec.name,
            ownerEmail: spec.ownerEmail ?? null,
            password,
            activationCode: spec.activationCode ?? null,
            starterCategories: false,
          },
          null,
        );
        const organizationId = created.organization.id;
        const branchId = created.branch.id;
        const manager = qr.manager;
        await manager.query(`SELECT set_config('app.current_org_id', $1, true)`, [organizationId]);

        if (spec.address) await manager.update(Branch, { id: branchId }, { address: spec.address });

        const pinned = new Set(spec.pinned ?? []);
        let productCount = 0;
        for (const [catIndex, cat] of (spec.categories ?? []).entries()) {
          const category = await manager.save(
            manager.create(Category, { organizationId, branchId, name: cat.name, sortOrder: catIndex, isActive: true }),
          );
          for (const [index, p] of (cat.products ?? []).entries()) {
            await manager.save(
              manager.create(Product, {
                id: randomUUID(),
                organizationId,
                branchId,
                categoryId: category.id,
                name: p.name,
                priceCents: Math.round(p.price * 100),
                sku: null,
                isActive: true,
                sortOrder: index,
                isPinned: pinned.has(p.name),
                options: p.options?.length ? p.options : null,
              }),
            );
            productCount++;
          }
        }
        return { code: created.branch.activationCode, productCount, categories: spec.categories?.length ?? 0 };
      });

      if (dryRun) await qr.rollbackTransaction();
      else await qr.commitTransaction();

      console.log(`${dryRun ? '○ (prueba)' : '✓'} ${spec.name}`);
      console.log(`  ${summary.productCount} productos en ${summary.categories} categorías`);
      console.log(`  Panel:        entra con «${spec.name}»${spec.ownerEmail ? ` o ${spec.ownerEmail}` : ''}`);
      console.log(`  Contraseña:   ${password}`);
      console.log(`  Código caja:  ${summary.code}\n`);
    } catch (err) {
      if (qr.isTransactionActive) await qr.rollbackTransaction();
      console.error(`✗ ${spec.name}: ${(err as Error).message} (no se guardó nada de este negocio)\n`);
      process.exitCode = 1;
    } finally {
      await qr.release();
    }
  }
  await dataSource.destroy();
}

void main();
