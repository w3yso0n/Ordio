import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { AuthService } from '../auth/auth.service';
import { changePasswordSchema, createBusinessSchema, updateSettingsSchema } from '@ordio/shared';
import { AuthUser } from '../auth/auth-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import type { JwtPayload } from '../auth/auth.types';
import { BusinessService } from './business.service';

/** Ajustes del negocio (panel). */
@Controller('admin/settings')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('owner', 'admin', 'manager')
export class SettingsController {
  constructor(private readonly business: BusinessService) {}

  @Get()
  get(@AuthUser() auth: JwtPayload) {
    return this.business.getSettings(auth);
  }

  @Patch()
  @Roles('owner', 'admin')
  update(@AuthUser() auth: JwtPayload, @Body() body: unknown) {
    return this.business.updateSettings(auth, updateSettingsSchema.parse(body));
  }

  @Post('password')
  password(@AuthUser() auth: JwtPayload, @Body() body: unknown) {
    const dto = changePasswordSchema.parse(body);
    return this.business.changePassword(auth, dto.currentPassword, dto.newPassword);
  }
}

/** Plataforma: alta y lista de negocios. Solo correos en PLATFORM_ADMIN_EMAILS. */
@Controller('platform/businesses')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('owner', 'admin')
export class PlatformController {
  constructor(
    private readonly business: BusinessService,
    private readonly auth: AuthService,
  ) {}

  @Get()
  list(@AuthUser() auth: JwtPayload) {
    return this.business.listBusinesses(auth);
  }

  @Post()
  create(@AuthUser() auth: JwtPayload, @Body() body: unknown) {
    return this.business.createBusiness(auth, createBusinessSchema.parse(body));
  }

  /** Cambia la configuración de un negocio (modo sencillo, nombre, giro). */
  @Patch(':id')
  update(@AuthUser() auth: JwtPayload, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.business.updateBusinessAsPlatform(auth, id, updateSettingsSchema.parse(body));
  }

  /** Entra a la empresa con permisos completos (o vuelve a la propia). Devuelve una sesión nueva. */
  @Post(':id/enter')
  enter(@AuthUser() auth: JwtPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.auth.enterBusiness(auth, id);
  }
}
