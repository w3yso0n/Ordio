import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Promoción "1 gratis por cada N" (ej. un consomé gratis por cada 5 tacos).
 * free_rule = { every: 5, categoryId: '<categoría que cuenta>' }. La caja pone el precio en $0 sola.
 */
export class ProductFreeRule1700000000011 implements MigrationInterface {
  name = 'ProductFreeRule1700000000011';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE products ADD COLUMN IF NOT EXISTS free_rule jsonb`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE products DROP COLUMN IF EXISTS free_rule`);
  }
}
