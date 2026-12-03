import { ArgumentsHost, Catch } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';

type ZodLike = { name: string; issues: Array<{ message?: string; path?: unknown[] }> };

function isZodError(error: unknown): error is ZodLike {
  return (error as ZodLike)?.name === 'ZodError' && Array.isArray((error as ZodLike).issues);
}

/**
 * Datos inválidos (esquemas de @ordio/shared) → 400 con un mensaje que se pueda mostrar tal cual.
 * Antes salían como 500 "Internal server error". Todo lo demás lo maneja Nest como siempre.
 */
@Catch()
export class ZodExceptionFilter extends BaseExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    // Choque con un índice único (dos altas iguales al mismo tiempo): 409 en vez de 500.
    const driver = (error as { driverError?: { code?: string }; code?: string })?.driverError ?? (error as { code?: string });
    if (driver?.code === '23505') {
      const res = host.switchToHttp().getResponse<{ status(code: number): { json(body: unknown): void } }>();
      res.status(409).json({ statusCode: 409, message: 'Ya existe un registro con esos datos. Revisa el nombre o el código e intenta de nuevo.' });
      return;
    }
    if (!isZodError(error)) {
      super.catch(error, host);
      return;
    }
    const res = host.switchToHttp().getResponse<{ status(code: number): { json(body: unknown): void } }>();
    const first = error.issues[0]?.message ?? '';
    const message = first && !/^Invalid|^Expected|^Too (small|big)/i.test(first) ? first : 'Revisa los datos e intenta de nuevo.';
    res.status(400).json({ statusCode: 400, message, issues: error.issues });
  }
}
