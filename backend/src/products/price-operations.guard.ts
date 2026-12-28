import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import { Request } from 'express';

@Injectable()
export class PriceOperationsGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const supplied = request.headers['x-price-operations-key'];
    const configured = process.env.PRICE_OPERATIONS_API_KEY;

    if (typeof supplied !== 'string' || !configured || configured.length < 32) {
      throw new UnauthorizedException('Operations credentials are invalid.');
    }

    const actual = Buffer.from(supplied, 'utf8');
    const expected = Buffer.from(configured, 'utf8');
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
      throw new UnauthorizedException('Operations credentials are invalid.');
    }
    return true;
  }
}
