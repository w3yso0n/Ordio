import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable, from } from 'rxjs';
import { concatMap } from 'rxjs/operators';
import { tenantAls } from '../tenant/tenant-context';

/**
 * Confirma la transacción de la petición **antes** de responder.
 *
 * Antes se confirmaba en `res.on('finish')`, ya con la respuesta enviada: si la caja hacía
 * `PUT /orders/:id` y enseguida `POST /orders/:id/send`, la segunda podía llegar antes del
 * commit y responder "Esta cuenta ya no está en el servidor". Con red lenta casi no se notaba;
 * en web o wifi rápido sí.
 *
 * Va registrado primero (el más externo) para que también cubra lo que guarda el interceptor
 * de idempotencia. Si el handler falla no se confirma nada: el middleware hace rollback.
 */
@Injectable()
export class TransactionCommitInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      concatMap((body) =>
        from(
          (async () => {
            const qr = tenantAls.getStore();
            if (qr && !qr.isReleased && qr.isTransactionActive) await qr.commitTransaction();
            return body;
          })(),
        ),
      ),
    );
  }
}
