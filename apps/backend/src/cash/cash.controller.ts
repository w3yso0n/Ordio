import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { cashMovementSchema, openCashSchema } from '@ordio/shared';
import { CashService } from './cash.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AuthUser } from '../auth/auth-user.decorator';
import type { JwtPayload } from '../auth/auth.types';

@Controller('cash/sessions')
@UseGuards(JwtAuthGuard)
export class CashController {
  constructor(private readonly cash: CashService) {}

  @Get('current')
  current(@AuthUser() auth: JwtPayload) {
    return this.cash.current(auth);
  }

  /** La caja (token de cajero) abre el día de su sucursal; requiere conexión. */
  @Post('open')
  open(@AuthUser() auth: JwtPayload, @Body() body: unknown) {
    const dto = openCashSchema.parse(body);
    return this.cash.openFromDevice(auth, dto.openingAmountCents);
  }

  /** La caja corrige con cuánto efectivo empezó el día (lo abre si aún no estaba). */
  @Post('current/opening')
  setOpening(@AuthUser() auth: JwtPayload, @Body() body: unknown) {
    const dto = openCashSchema.parse(body);
    return this.cash.setOpeningAmount(auth, null, dto.openingAmountCents);
  }

  @Post(':id/movements')
  movement(@Param('id') id: string, @AuthUser() auth: JwtPayload, @Body() body: unknown) {
    const dto = cashMovementSchema.parse(body);
    return this.cash.addMovement(id, auth, dto);
  }
}
