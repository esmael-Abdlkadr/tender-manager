import { createHash, timingSafeEqual } from 'node:crypto';
import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { ENVIRONMENT, type Environment } from '../config/environment.js';

@Injectable()
export class TimerGuard implements CanActivate {
  private readonly expected: Buffer;

  constructor(@Inject(ENVIRONMENT) environment: Environment) {
    this.expected = digest(`Bearer ${environment.TIMER_SECRET}`);
  }

  canActivate(context: ExecutionContext): boolean {
    const { authorization = '' } = context.switchToHttp().getRequest<Request>().headers;
    if (!timingSafeEqual(digest(authorization), this.expected)) {
      throw new UnauthorizedException();
    }
    return true;
  }
}

function digest(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}
