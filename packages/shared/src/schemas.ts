import { z } from 'zod';

export const uuidSchema = z.string().uuid();

/**
 * Entrar al panel: `email` acepta el correo **o el nombre del negocio** (por compatibilidad
 * se llama igual; `identifier` es el nombre nuevo y tiene prioridad).
 */
export const adminLoginSchema = z
  .object({
    identifier: z.string().trim().min(2).max(160).optional(),
    email: z.string().trim().min(2).max(160).optional(),
    password: z.string().min(1).max(200),
  })
  .refine((v) => Boolean(v.identifier ?? v.email), { message: 'Escribe tu correo o el nombre del negocio' })
  .transform((v) => ({ identifier: (v.identifier ?? v.email)!, password: v.password }));

export const devicePairSchema = z.object({
  activationCode: z.string().min(4),
  name: z.string().min(1),
  platform: z.enum(['android', 'ios', 'web']).default('android'),
});

export const pinLoginSchema = z.object({
  userId: z.string().uuid(),
  pin: z.string().min(4).max(8),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(1),
});

export const orderItemSchema = z.object({
  id: z.string().uuid(),
  productId: z.string().uuid().nullable(),
  nameSnapshot: z.string().min(1),
  unitPriceCents: z.number().int().nonnegative(),
  qty: z.number().int().nonnegative(),
  note: z.string().nullable().optional(),
});

export const upsertOrderSchema = z.object({
  branchId: z.string().uuid(),
  cashierUserId: z.string().uuid(),
  cashRegisterSessionId: z.string().uuid().nullable().optional(),
  tableLabel: z.string().trim().max(40).nullable().optional(),
  note: z.string().nullable().optional(),
  clientCreatedAt: z.string().datetime(),
  items: z.array(orderItemSchema).min(1),
});

export const payOrderSchema = z.object({
  method: z
    .enum(['cash', 'card', 'transfer'])
    .transform((value) => (value === 'card' ? 'transfer' : value)),
  amountCents: z.number().int().positive(),
  // Opcional: si falta o ya cerró, el servidor usa el día abierto o lo abre solo.
  cashRegisterSessionId: z.string().uuid().nullable().optional(),
});

export const openCashSchema = z.object({
  openingAmountCents: z.number().int().nonnegative(),
});

export const adminOpenCashSchema = z.object({
  branchId: z.string().uuid(),
  openingAmountCents: z.number().int().nonnegative(),
});

export const closeCashSchema = z.object({
  declaredClosingCents: z.number().int().nonnegative(),
});

export const cashMovementSchema = z.object({
  type: z.enum(['deposit', 'withdrawal', 'expense']),
  amountCents: z.number().int().positive(),
  note: z.string().nullable().optional(),
});

export const freeRuleSchema = z.object({
  every: z.number().int().min(1).max(100),
  categoryId: z.string().uuid(),
});
export type FreeRule = z.infer<typeof freeRuleSchema>;

export const upsertProductSchema = z.object({
  categoryId: z.string().uuid(),
  name: z.string().min(1),
  priceCents: z.number().int().nonnegative(),
  sku: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
  isPinned: z.boolean().optional(),
  /** Opciones a elegir en la caja (ej. Verde, Rojo, Negro). */
  options: z.array(z.string().trim().min(1).max(40)).max(12).nullable().optional(),
  /** Promoción: 1 gratis por cada `every` productos de la categoría (ej. consomé gratis por cada 5 tacos). */
  freeRule: freeRuleSchema.nullable().optional(),
});

export const pinProductSchema = z.object({
  isPinned: z.boolean(),
});

export const upsertCategorySchema = z.object({
  name: z.string().min(1),
  sortOrder: z.number().int().optional(),
  isActive: z.boolean().optional(),
});

export const upsertUserSchema = z.object({
  displayName: z.string().min(1),
  role: z.enum(['owner', 'admin', 'manager', 'cashier']),
  email: z.string().email().nullable().optional(),
  password: z.string().min(8).optional(),
  pin: z.string().min(4).max(8).optional(),
  branchId: z.string().uuid().nullable().optional(),
  isActive: z.boolean().optional(),
});

export const upsertBranchSchema = z.object({
  name: z.string().min(1),
  activationCode: z.string().min(4).max(32).optional(),
  address: z.string().nullable().optional(),
});

export const upsertSupplySchema = z.object({
  name: z.string().min(1),
  sortOrder: z.number().int().optional(),
});

export const upsertSupplyExpenseSchema = z.object({
  year: z.number().int().min(2000).max(2100),
  month: z.number().int().min(1).max(12),
  amountCents: z.number().int().nonnegative(),
});

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida, usa AAAA-MM-DD.');
/** Filtros de Ventas en el panel (query string). Vacío = sin filtro. */
export const salesQuerySchema = z.object({
  from: isoDay.optional(),
  to: isoDay.optional(),
  branchId: z.string().uuid().optional().or(z.literal('').transform(() => undefined)),
  method: z.enum(['cash', 'transfer']).optional().or(z.literal('').transform(() => undefined)),
  status: z.enum(['paid', 'voided']).optional().or(z.literal('').transform(() => undefined)),
  cashierId: z.string().uuid().optional().or(z.literal('').transform(() => undefined)),
  q: z.string().max(80).optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(200).optional(),
});

/** Giros con categorías de arranque. Cualquier otro texto se guarda tal cual. */
export const BUSINESS_TYPES = [
  { id: 'tacos', label: 'Taquería / comida', categories: ['Tacos', 'Especialidades', 'Bebidas', 'Extras'] },
  { id: 'mariscos', label: 'Mariscos / aguachiles', categories: ['Aguachiles', 'Cócteles', 'Ceviches', 'Bebidas'] },
  { id: 'neveria', label: 'Nevería / paletería', categories: ['Helados', 'Paletas', 'Aguas', 'Toppings'] },
  { id: 'cafeteria', label: 'Cafetería', categories: ['Bebidas calientes', 'Bebidas frías', 'Alimentos', 'Postres'] },
  { id: 'perfumeria', label: 'Perfumería / belleza', categories: ['Perfumes', 'Cuidado personal', 'Accesorios'] },
  { id: 'tienda', label: 'Tienda / abarrotes', categories: ['Abarrotes', 'Bebidas', 'Botanas', 'Limpieza'] },
  { id: 'otro', label: 'Otro', categories: ['General'] },
] as const;

/** Alta de un negocio nuevo desde el panel de plataforma. */
export const createBusinessSchema = z.object({
  name: z.string().trim().min(2, 'Escribe el nombre del negocio').max(80),
  businessType: z.string().trim().max(40).optional().nullable(),
  ownerName: z.string().trim().min(1, 'Escribe el nombre del dueño').max(80),
  ownerEmail: z
    .string()
    .trim()
    .toLowerCase()
    .email('Correo no válido')
    .optional()
    .nullable()
    .or(z.literal('').transform(() => null)),
  password: z.string().min(6, 'La contraseña debe tener al menos 6 caracteres').max(200),
  /** Código para activar la caja; si va vacío se genera a partir del nombre. */
  activationCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{4,20}$/, 'El código lleva de 4 a 20 letras o números')
    .optional()
    .nullable()
    .or(z.literal('').transform(() => null)),
  starterCategories: z.boolean().optional().default(true),
});

/** Ajustes del negocio que cambia el dueño. */
export const updateSettingsSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  businessType: z.string().trim().max(40).optional().nullable(),
  simpleMode: z.boolean().optional(),
  askCheckName: z.boolean().optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(6, 'La contraseña nueva debe tener al menos 6 caracteres').max(200),
});
