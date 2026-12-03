import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Admin de plataforma (Sistema): un permiso guardado en el usuario, no en variables de entorno.
 * Solo se da desde la base; ninguna pantalla de una empresa puede activarlo.
 */
export class PlatformAdmin1700000000010 implements MigrationInterface {
  name = 'PlatformAdmin1700000000010';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS is_platform_admin boolean NOT NULL DEFAULT false`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE users DROP COLUMN IF EXISTS is_platform_admin`);
  }
}
