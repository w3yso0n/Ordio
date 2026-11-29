import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { JwtPayload } from './auth.types';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request & { auth?: JwtPayload }>();
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing token');
    }
    let payload: JwtPayload & { refresh?: boolean };
    try {
      payload = this.jwt.verify<JwtPayload & { refresh?: boolean }>(header.slice(7));
    } catch {
      throw new UnauthorizedException('Invalid token');
    }
    // Un refresh token solo sirve en /auth/refresh, nunca como token de acceso.
    if (payload.refresh) throw new UnauthorizedException('Invalid token');
    req.auth = payload;
    return true;
  }
}
