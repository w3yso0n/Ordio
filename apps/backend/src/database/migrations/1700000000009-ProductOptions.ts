import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Opciones de un producto (ej. Aguachile: Verde / Rojo / Negro).
 * En la caja se elige una al tocar el producto y va en la comanda y el ticket.
 */
export class ProductOptions1700000000009 implements MigrationInterface {
  name = 'ProductOptions1700000000009';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE products ADD COLUMN IF NOT EXISTS options jsonb`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE products DROP COLUMN IF EXISTS options`);
  }
}
