/**
 * Cuánto dura una sesión sin volver a escribir la contraseña o el código.
 * Cada renovación entrega un refresh token nuevo, así que quien usa la app seguido
 * prácticamente nunca tiene que volver a entrar. Se puede cambiar con variables de entorno.
 */
export const SESSION_DAYS = '60d';

export function cashierRefreshExpires() {
  return process.env.JWT_REFRESH_EXPIRES ?? SESSION_DAYS;
}

export function adminRefreshExpires() {
  return process.env.JWT_ADMIN_REFRESH_EXPIRES ?? SESSION_DAYS;
}

/** Correos de quienes administran la plataforma (dan de alta negocios). Separados por coma. */
export function platformAdminEmails(): string[] {
  return (process.env.PLATFORM_ADMIN_EMAILS ?? '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}
