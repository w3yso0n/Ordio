import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Arranque sin fricción:
 * - `opened_automatically`: la caja abre el día sola (fondo $0) en la primera venta si nadie lo abrió.
 *   El panel lo marca para que el dueño capture después con cuánto empezó.
 * - `lookup_admins_by_business`: entrar al panel con el nombre del negocio (o su slug) en vez del correo.
 * - Multiempresa: giro del negocio, modo sencillo y funciones para dar de alta negocios nuevos.
 */
export class EasyStart1700000000008 implements MigrationInterface {
  name = 'EasyStart1700000000008';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE cash_register_sessions
      ADD COLUMN IF NOT EXISTS opened_automatically boolean NOT NULL DEFAULT false
    `);

    // Normaliza para comparar: minúsculas, sin acentos y con espacios simples.
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION ordio_normalize_name(p text)
      RETURNS text
      LANGUAGE sql
      IMMUTABLE
      AS $$
        SELECT regexp_replace(
          translate(lower(trim(coalesce(p, ''))), 'áàäâéèëêíìïîóòöôúùüûñç', 'aaaaeeeeiiiioooouuuunc'),
          '\\s+', ' ', 'g'
        )
      $$
    `);

    // Devuelve a todos los usuarios del panel de ese negocio; el backend prueba la contraseña
    // contra cada uno (primero el dueño). Solo lo puede llamar el rol de la app.
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION lookup_admins_by_business(p_name text)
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
        FROM organizations o
        JOIN users u ON u.organization_id = o.id
        WHERE (ordio_normalize_name(o.name) = ordio_normalize_name(p_name)
               OR lower(o.slug) = lower(trim(p_name)))
          AND u.deleted_at IS NULL
          AND u.password_hash IS NOT NULL
          AND u.role::text IN ('owner', 'admin', 'manager')
        ORDER BY CASE u.role::text WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, u.created_at
        LIMIT 20
      $$
    `);
    // Mismo correo en dos negocios: el login prueba la contraseña contra todos.
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION lookup_admins_by_email(p_email text)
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
        WHERE lower(u.email) = lower(trim(p_email))
          AND u.deleted_at IS NULL
          AND u.password_hash IS NOT NULL
          AND u.role::text IN ('owner', 'admin', 'manager')
        ORDER BY u.created_at
        LIMIT 20
      $$
    `);

    // Multiempresa: giro del negocio y modo sencillo del panel (los negocios nuevos empiezan sencillos;
    // los que ya existían se quedan con el panel completo que ya conocen).
    await queryRunner.query(`ALTER TABLE organizations ADD COLUMN IF NOT EXISTS business_type text`);
    await queryRunner.query(`
      ALTER TABLE organizations ADD COLUMN IF NOT EXISTS simple_mode boolean NOT NULL DEFAULT true
    `);
    await queryRunner.query(`UPDATE organizations SET simple_mode = false`);

    // Revisiones globales que RLS no deja ver desde un negocio: nombre y código de caja únicos.
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION business_name_taken(p_name text, p_except uuid)
      RETURNS boolean
      LANGUAGE sql
      SECURITY DEFINER
      SET search_path = public
      AS $$
        SELECT EXISTS (
          SELECT 1 FROM organizations o
          WHERE ordio_normalize_name(o.name) = ordio_normalize_name(p_name)
            AND (p_except IS NULL OR o.id <> p_except)
        )
      $$
    `);
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION activation_code_taken(p_code text)
      RETURNS boolean
      LANGUAGE sql
      SECURITY DEFINER
      SET search_path = public
      AS $$
        SELECT EXISTS (SELECT 1 FROM branches b WHERE upper(b.activation_code) = upper(trim(p_code)))
      $$
    `);

    // Panel de plataforma (quien da de alta negocios): lista de todos los negocios con totales.
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION platform_list_businesses()
      RETURNS TABLE (
        id uuid,
        name text,
        slug text,
        business_type text,
        simple_mode boolean,
        created_at timestamptz,
        branch_count bigint,
        activation_codes text,
        owner_name text,
        owner_email text,
        sales_count bigint,
        last_sale_at timestamptz
      )
      LANGUAGE sql
      SECURITY DEFINER
      SET search_path = public
      AS $$
        SELECT o.id, o.name, o.slug, o.business_type, o.simple_mode, o.created_at,
          (SELECT count(*) FROM branches b WHERE b.organization_id = o.id),
          (SELECT string_agg(b.activation_code, ', ' ORDER BY b.created_at) FROM branches b WHERE b.organization_id = o.id),
          (SELECT u.display_name FROM users u WHERE u.organization_id = o.id AND u.role::text = 'owner' AND u.deleted_at IS NULL ORDER BY u.created_at LIMIT 1),
          (SELECT u.email FROM users u WHERE u.organization_id = o.id AND u.role::text = 'owner' AND u.deleted_at IS NULL ORDER BY u.created_at LIMIT 1),
          (SELECT count(*) FROM sales s WHERE s.organization_id = o.id AND s.status = 'paid'),
          (SELECT max(s.created_at) FROM sales s WHERE s.organization_id = o.id)
        FROM organizations o
        ORDER BY o.created_at DESC
      $$
    `);

    for (const fn of [
      'lookup_admins_by_business(text)',
      'lookup_admins_by_email(text)',
      'business_name_taken(text, uuid)',
      'activation_code_taken(text)',
      'platform_list_businesses()',
    ]) {
      await queryRunner.query(`REVOKE ALL ON FUNCTION ${fn} FROM PUBLIC`);
      await queryRunner.query(`GRANT EXECUTE ON FUNCTION ${fn} TO ordio_app`);
    }
    await queryRunner.query(`GRANT EXECUTE ON FUNCTION ordio_normalize_name(text) TO ordio_app`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP FUNCTION IF EXISTS platform_list_businesses()`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS activation_code_taken(text)`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS business_name_taken(text, uuid)`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS lookup_admins_by_email(text)`);
    await queryRunner.query(`ALTER TABLE organizations DROP COLUMN IF EXISTS simple_mode`);
    await queryRunner.query(`ALTER TABLE organizations DROP COLUMN IF EXISTS business_type`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS lookup_admins_by_business(text)`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS ordio_normalize_name(text)`);
    await queryRunner.query(`ALTER TABLE cash_register_sessions DROP COLUMN IF EXISTS opened_automatically`);
  }
}
