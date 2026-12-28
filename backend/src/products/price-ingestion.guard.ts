import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import { Request } from 'express';

@Injectable()
export class PriceIngestionGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const configuredKey = process.env.PRICE_INGESTION_API_KEY;
    const suppliedKey = context.switchToHttp().getRequest<Request>()
      .headers['x-price-ingestion-key'];

    if (
      !configuredKey ||
      typeof suppliedKey !== 'string' ||
      configuredKey.length < 32
    ) {
      throw new UnauthorizedException('Price ingestion credentials are invalid.');
    }

    const expected = Buffer.from(configuredKey, 'utf8');
    const actual = Buffer.from(suppliedKey, 'utf8');
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      throw new UnauthorizedException('Price ingestion credentials are invalid.');
    }

    return true;
  }
}
