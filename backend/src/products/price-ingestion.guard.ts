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
    const retailerKey = process.env[retailerKeyName];
    const allowLegacyKey = process.env.PRICE_INGESTION_ALLOW_LEGACY_SHARED_KEY === 'true';
    const configuredKey = retailerKey || (allowLegacyKey ? process.env.PRICE_INGESTION_API_KEY : undefined);

    if (!configuredKey || configuredKey.length < 32) {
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
