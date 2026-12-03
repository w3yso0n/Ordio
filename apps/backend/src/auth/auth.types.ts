export type JwtTyp = 'admin' | 'device' | 'cashier';

export type JwtPayload = {
  sub: string;
  typ: JwtTyp;
  organizationId: string;
  branchId?: string;
  deviceId?: string;
  userId?: string;
  role?: string;
  /** Sistema: admin de plataforma operando dentro de otra empresa (su usuario y su empresa). */
  platformUserId?: string;
  platformOrgId?: string;
};
