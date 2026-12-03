import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { ReportsService } from './reports.service';
import { EventsModule } from '../events/events.module';
import { CashModule } from '../cash/cash.module';
import { OrdersModule } from '../orders/orders.module';

@Module({
  imports: [EventsModule, CashModule, OrdersModule],
  controllers: [AdminController],
  providers: [AdminService, ReportsService],
})
export class AdminModule {}
