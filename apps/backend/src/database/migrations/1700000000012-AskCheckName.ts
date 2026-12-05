import { MigrationInterface, QueryRunner } from 'typeorm';

/** Ajuste por negocio: la caja pide un nombre para cada cuenta (ej. «Abraham»). Se guarda en orders.table_label. */
export class AskCheckName1700000000012 implements MigrationInterface {
  name = 'AskCheckName1700000000012';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE organizations ADD COLUMN IF NOT EXISTS ask_check_name boolean NOT NULL DEFAULT false`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE organizations DROP COLUMN IF EXISTS ask_check_name`);
  }
}
