import { Module, NestModule, MiddlewareConsumer, RequestMethod } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from './database/database.module';
import { TenantMiddleware } from './tenant/tenant.middleware';
import { AuthModule } from './auth/auth.module';
import { CatalogModule } from './catalog/catalog.module';
import { OrdersModule } from './orders/orders.module';
import { CashModule } from './cash/cash.module';
import { AdminModule } from './admin/admin.module';
import { BusinessModule } from './business/business.module';
import { EventsModule } from './events/events.module';
import { HealthController } from './health/health.controller';
import { IdempotencyInterceptor } from './common/idempotency.interceptor';
import { LoggingInterceptor } from './common/logging.interceptor';
import { TransactionCommitInterceptor } from './common/transaction-commit.interceptor';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' }),
    DatabaseModule,
    AuthModule,
    CatalogModule,
    OrdersModule,
    CashModule,
    AdminModule,
    BusinessModule,
    EventsModule,
  ],
  controllers: [HealthController],
  providers: [
    // Primero: el más externo, confirma la transacción antes de responder.
    { provide: APP_INTERCEPTOR, useClass: TransactionCommitInterceptor },
    { provide: APP_INTERCEPTOR, useClass: LoggingInterceptor },
    { provide: APP_INTERCEPTOR, useClass: IdempotencyInterceptor },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(TenantMiddleware).forRoutes({ path: '*', method: RequestMethod.ALL });
  }
}
