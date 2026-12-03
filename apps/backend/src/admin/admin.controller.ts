import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
  Res,
  ParseUUIDPipe,
} from '@nestjs/common';
import { upsertBranchSchema, upsertCategorySchema, upsertProductSchema, upsertUserSchema, upsertSupplySchema, upsertSupplyExpenseSchema, adminOpenCashSchema, openCashSchema, closeCashSchema, cashMovementSchema, salesQuerySchema, zonedParts } from '@ordio/shared';
import { AdminService } from './admin.service';
import { ReportsService } from './reports.service';
import type { Response } from 'express';
import { CashService } from '../cash/cash.service';
import { OrdersService } from '../orders/orders.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { AuthUser } from '../auth/auth-user.decorator';
import type { JwtPayload } from '../auth/auth.types';

@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('owner', 'admin', 'manager')
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly cash: CashService,
    private readonly reports: ReportsService,
    private readonly orders: OrdersService,
  ) {}

  @Get('dashboard/today')
  dashboard(@AuthUser() auth: JwtPayload, @Query('branchId') branchId?: string) {
    return this.reports.dashboard(auth, branchId || undefined);
  }

  @Get('branches')
  branches(@AuthUser() auth: JwtPayload) {
    return this.admin.branches(auth);
  }

  @Post('branches')
  @Roles('owner', 'admin')
  createBranch(@AuthUser() auth: JwtPayload, @Body() body: unknown) {
    const dto = upsertBranchSchema.parse(body);
    return this.admin.upsertBranch(auth, undefined, dto);
  }

  @Put('branches/:id')
  @Roles('owner', 'admin')
  updateBranch(@AuthUser() auth: JwtPayload, @Param('id') id: string, @Body() body: unknown) {
    const dto = upsertBranchSchema.parse(body);
    return this.admin.upsertBranch(auth, id, dto);
  }

  @Delete('branches/:id')
  @Roles('owner', 'admin')
  deleteBranch(@Param('id') id: string) {
    return this.admin.deleteBranch(id);
  }

  @Get('categories')
  @Roles('owner', 'admin')
  categories(@Query('branchId') branchId: string) {
    return this.admin.categories(branchId);
  }

  @Post('categories')
  @Roles('owner', 'admin')
  createCategory(@AuthUser() auth: JwtPayload, @Query('branchId') branchId: string, @Body() body: unknown) {
    const dto = upsertCategorySchema.parse(body);
    return this.admin.createCategory(auth, branchId, dto.name, dto.sortOrder);
  }

  @Put('categories/:id')
  @Roles('owner', 'admin')
  updateCategory(@Param('id') id: string, @Body() body: unknown) {
    const dto = upsertCategorySchema.parse(body);
    return this.admin.updateCategory(id, dto);
  }

  @Delete('categories/:id')
  @Roles('owner', 'admin')
  deleteCategory(@Param('id') id: string) {
    return this.admin.deleteCategory(id);
  }

  @Get('products')
  @Roles('owner', 'admin')
  products(@Query('branchId') branchId: string) {
    return this.admin.products(branchId);
  }

  @Post('products')
  @Roles('owner', 'admin')
  createProduct(@AuthUser() auth: JwtPayload, @Query('branchId') branchId: string, @Body() body: unknown) {
    const dto = upsertProductSchema.parse(body);
    return this.admin.upsertProduct(auth, branchId, undefined, dto);
  }

  @Put('products/:id')
  @Roles('owner', 'admin')
  updateProduct(
    @AuthUser() auth: JwtPayload,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const dto = upsertProductSchema.parse(body);
    return this.admin.upsertProduct(auth, branchId, id, dto);
  }

  @Delete('products/:id')
  @Roles('owner', 'admin')
  deleteProduct(@Param('id') id: string) {
    return this.admin.deleteProduct(id);
  }

  @Get('supplies')
  @Roles('owner', 'admin')
  async supplies(@AuthUser() auth: JwtPayload, @Query('year') year?: string, @Query('month') month?: string) {
    const now = zonedParts(new Date(), await this.admin.timeZone(auth.organizationId));
    const y = Number(year);
    const m = Number(month);
    return this.admin.supplies(
      Number.isInteger(y) && y >= 2000 ? y : now.year,
      Number.isInteger(m) && m >= 1 && m <= 12 ? m : now.month,
    );
  }

  @Post('supplies')
  @Roles('owner', 'admin')
  createSupply(@AuthUser() auth: JwtPayload, @Body() body: unknown) {
    const dto = upsertSupplySchema.parse(body);
    return this.admin.upsertSupply(auth, undefined, dto.name);
  }

  @Put('supplies/:id')
  @Roles('owner', 'admin')
  updateSupply(@AuthUser() auth: JwtPayload, @Param('id') id: string, @Body() body: unknown) {
    const dto = upsertSupplySchema.parse(body);
    return this.admin.upsertSupply(auth, id, dto.name);
  }

  @Delete('supplies/:id')
  @Roles('owner', 'admin')
  deleteSupply(@Param('id') id: string) {
    return this.admin.deleteSupply(id);
  }

  @Put('supplies/:id/expense')
  @Roles('owner', 'admin')
  upsertSupplyExpense(@AuthUser() auth: JwtPayload, @Param('id') id: string, @Body() body: unknown) {
    const dto = upsertSupplyExpenseSchema.parse(body);
    return this.admin.upsertSupplyExpense(auth, id, dto);
  }

  @Get('users')
  @Roles('owner', 'admin')
  users() {
    return this.admin.users();
  }

  @Post('users')
  @Roles('owner', 'admin')
  createUser(@AuthUser() auth: JwtPayload, @Body() body: unknown) {
    const dto = upsertUserSchema.parse(body);
    return this.admin.upsertUser(auth, undefined, dto);
  }

  @Put('users/:id')
  @Roles('owner', 'admin')
  updateUser(@AuthUser() auth: JwtPayload, @Param('id') id: string, @Body() body: unknown) {
    const dto = upsertUserSchema.parse(body);
    return this.admin.upsertUser(auth, id, dto);
  }

  @Delete('users/:id')
  @Roles('owner', 'admin')
  deleteUser(@Param('id') id: string) {
    return this.admin.deleteUser(id);
  }

  @Get('sales')
  sales(@AuthUser() auth: JwtPayload, @Query() query: Record<string, string>) {
    return this.reports.sales(auth, salesQuerySchema.parse(query));
  }

  @Get('sales/filters')
  salesFilters(@AuthUser() auth: JwtPayload) {
    return this.reports.salesFilterOptions(auth);
  }

  @Get('sales/export')
  async salesExport(
    @AuthUser() auth: JwtPayload,
    @Query() query: Record<string, string>,
    @Res({ passthrough: true }) res: Response,
  ) {
    const level = query.level === 'items' ? 'items' : 'tickets';
    const report = await this.reports.salesCsv(auth, salesQuerySchema.parse(query), level);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${report.filename}"`);
    res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, X-Report-Truncated');
    if (report.truncated) res.setHeader('X-Report-Truncated', '1');
    return report.body;
  }

  @Get('kitchen')
  kitchen(@AuthUser() auth: JwtPayload, @Query('branchId') branchId: string) {
    if (!branchId) return { tickets: [], openOrders: [] };
    return this.admin.kitchen(auth, branchId);
  }

  @Post('kitchen/:id/printed')
  markKitchenPrinted(@AuthUser() auth: JwtPayload, @Param('id') id: string) {
    return this.admin.markKitchenPrinted(auth, id);
  }

  @Get('cash')
  cashDay(@AuthUser() auth: JwtPayload, @Query('branchId') branchId: string) {
    if (!branchId) {
      return { session: null, summary: null, history: [], movements: [] };
    }
    return this.cash.summaryForBranch(auth, branchId);
  }

  @Post('cash/open')
  openCash(@AuthUser() auth: JwtPayload, @Body() body: unknown) {
    const dto = adminOpenCashSchema.parse(body);
    return this.cash.openForBranch(auth, dto.branchId, dto.openingAmountCents);
  }

  /** Corrige el fondo inicial del día abierto (por ejemplo, si la caja lo abrió sola en $0). */
  @Post('cash/:id/opening')
  setCashOpening(@AuthUser() auth: JwtPayload, @Param('id') id: string, @Body() body: unknown) {
    const dto = openCashSchema.parse(body);
    return this.cash.setOpeningAmount(auth, id, dto.openingAmountCents);
  }

  @Post('cash/:id/movements')
  addCashMovement(@AuthUser() auth: JwtPayload, @Param('id') id: string, @Body() body: unknown) {
    const dto = cashMovementSchema.parse(body);
    return this.cash.addMovement(id, auth, dto);
  }

  @Delete('cash/movements/:id')
  deleteCashMovement(@AuthUser() auth: JwtPayload, @Param('id') id: string) {
    return this.cash.deleteMovement(auth, id);
  }

  /** Anular una cuenta abierta. Solo dueño y admin (el encargado y la caja no pueden). */
  @Post('orders/:id/void')
  @Roles('owner', 'admin')
  voidOrder(@Param('id', ParseUUIDPipe) id: string) {
    return this.orders.voidOrderAsAdmin(id);
  }

  @Post('cash/:id/close')
  closeCash(@AuthUser() auth: JwtPayload, @Param('id') id: string, @Body() body: unknown) {
    const dto = closeCashSchema.parse(body);
    return this.cash.closeForBranch(id, auth, dto.declaredClosingCents);
  }
}
