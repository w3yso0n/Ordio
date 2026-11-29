import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Rol `manager` (encargado de sucursal): entra al panel web con correo y contraseña,
 * pero solo ve la sucursal que tiene asignada.
 */
export class BranchManager1700000000007 implements MigrationInterface {
  name = 'BranchManager1700000000007';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'manager'`);
    // Se compara como texto: el valor nuevo del enum no se puede usar dentro de la misma transacción.
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION lookup_admin_by_email(p_email text)
      RETURNS TABLE (
        user_id uuid,
        organization_id uuid,
        password_hash text,
        role user_role,
        is_active boolean
      )
      LANGUAGE sql
      SECURITY DEFINER
      SET search_path = public
      AS $$
        SELECT u.id, u.organization_id, u.password_hash, u.role, u.is_active
        FROM users u
        WHERE lower(u.email) = lower(p_email)
          AND u.deleted_at IS NULL
          AND u.role::text IN ('owner', 'admin', 'manager')
        LIMIT 1
      $$
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS sales_org_created_idx ON sales (organization_id, created_at DESC)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS sales_org_created_idx`);
    // Postgres no permite quitar un valor de un enum; solo se deja de aceptar en el login.
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION lookup_admin_by_email(p_email text)
      RETURNS TABLE (
        user_id uuid,
        organization_id uuid,
        password_hash text,
        role user_role,
        is_active boolean
      )
      LANGUAGE sql
      SECURITY DEFINER
      SET search_path = public
      AS $$
        SELECT u.id, u.organization_id, u.password_hash, u.role, u.is_active
        FROM users u
        WHERE lower(u.email) = lower(p_email)
          AND u.deleted_at IS NULL
          AND u.role::text IN ('owner', 'admin')
        LIMIT 1
      $$
    `);
  }
}
