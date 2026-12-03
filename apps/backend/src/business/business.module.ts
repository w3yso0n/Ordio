import { Module } from '@nestjs/common';
import { BusinessService } from './business.service';
import { PlatformController, SettingsController } from './business.controller';

@Module({
  controllers: [SettingsController, PlatformController],
  providers: [BusinessService],
})
export class BusinessModule {}
