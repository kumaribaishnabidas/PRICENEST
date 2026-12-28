import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';

type IngestionRequest = Request & { params: { listingId?: string } };

@Injectable()
export class PriceIngestionGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<IngestionRequest>();
    const listingId = request.params?.listingId;
    const suppliedKey = request.headers['x-price-ingestion-key'];

    if (!listingId || typeof suppliedKey !== 'string') {
      throw new UnauthorizedException('Price ingestion credentials are invalid.');
    }

    const listing = await this.prisma.retailerListing.findUnique({
      where: { id: listingId },
      select: { retailer: { select: { id: true, status: true } } },
    });

    if (!listing || listing.retailer.status !== 'ACTIVE') {
      throw new UnauthorizedException('Price ingestion credentials are invalid.');
    }

    const retailerKeyName = `PRICE_INGESTION_API_KEY_${listing.retailer.id.toUpperCase().replace(/[^A-Z0-9]/g, '_')}`;
    const configuredKeys = [
      process.env[retailerKeyName],
      process.env[`${retailerKeyName}_PREVIOUS`],
    ].filter((value): value is string => typeof value === 'string' && value.length >= 32);
    const allowLegacyKey = process.env.PRICE_INGESTION_ALLOW_LEGACY_SHARED_KEY === 'true';
    if (allowLegacyKey) {
      const legacyKey = process.env.PRICE_INGESTION_API_KEY;
      if (legacyKey && legacyKey.length >= 32) configuredKeys.push(legacyKey);
    }

    const actual = Buffer.from(suppliedKey, 'utf8');
    const matches = configuredKeys.some((configuredKey) => {
      const expected = Buffer.from(configuredKey, 'utf8');
      return expected.length === actual.length && timingSafeEqual(expected, actual);
    });
    if (!matches) {
      throw new UnauthorizedException('Price ingestion credentials are invalid.');
    }

    return true;
  }
}
