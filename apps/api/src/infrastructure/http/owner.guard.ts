import { CanActivate, ExecutionContext, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { APP_CONFIG, type AppConfig } from '../config/env.js';

@Injectable()
export class OwnerGuard implements CanActivate {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const key = request.header('x-owner-key');
    if (!key || key !== this.config.ownerApiKey) {
      throw new UnauthorizedException('Clave de dueño inválida.');
    }
    return true;
  }
}
