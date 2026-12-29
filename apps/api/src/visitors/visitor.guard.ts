import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { readVisitorCookie } from './visitor-cookie.js';
import type { VisitorId } from './visitor-id.js';

function requireVisitorId(context: ExecutionContext): VisitorId {
  const visitorId = readVisitorCookie(context.switchToHttp().getRequest<Request>());
  if (!visitorId) {
    throw new UnauthorizedException('Start a visit first');
  }
  return visitorId;
}

@Injectable()
export class VisitorGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    requireVisitorId(context);
    return true;
  }
}

export const CurrentVisitorId = createParamDecorator((_data: undefined, context) =>
  requireVisitorId(context),
);
