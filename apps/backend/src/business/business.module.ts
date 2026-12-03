import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { BusinessService } from './business.service';
import { PlatformController, SettingsController } from './business.controller';

@Module({
  imports: [AuthModule],
  controllers: [SettingsController, PlatformController],
  providers: [BusinessService],
})
export class BusinessModule {}
