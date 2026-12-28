import { BadRequestException, Body, ConflictException, Controller, Get, NotFoundException, Param, Patch, Query, UseGuards } from '@nestjs/common';
import { IsIn, IsString } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { PriceOperationsGuard } from './price-operations.guard';

class ReviewProductDto {
  @IsString()
  @IsIn(['ACTIVE', 'INACTIVE'])
  status!: 'ACTIVE' | 'INACTIVE';
}

@Controller('integrations/operations')
@UseGuards(PriceOperationsGuard)
export class PriceOperationsController {
  constructor(private readonly prisma: PrismaService) {}


  @Get('products/pending-review')
  async pendingProducts(@Query('limit') limitValue?: string) {
    const limit = limitValue === undefined ? 50 : Number(limitValue);
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
      throw new BadRequestException('limit must be an integer between 1 and 100.');
    }
    return this.prisma.product.findMany({
      where: { status: 'NEEDS_REVIEW' },
      orderBy: { createdAt: 'asc' },
      take: limit,
      select: {
        id: true,
        name: true,
        brand: true,
        description: true,
        category: true,
        createdAt: true,
        variants: {
          select: { id: true, sku: true, gtin: true, mpn: true, attributes: true },
        },
      },
    });
  }

  @Patch('products/:productId/review')
  async reviewProduct(
    @Param('productId') productId: string,
    @Body() body: ReviewProductDto,
  ) {
    const updated = await this.prisma.product.updateMany({
      where: { id: productId, status: 'NEEDS_REVIEW' },
      data: { status: body.status },
    });
    if (updated.count === 0) {
      const product = await this.prisma.product.findUnique({
        where: { id: productId },
        select: { id: true },
      });
      if (!product) throw new NotFoundException('Product was not found.');
      throw new ConflictException('Product is no longer awaiting review.');
    }
    return this.prisma.product.findUnique({
      where: { id: productId },
      select: { id: true, name: true, brand: true, category: true, status: true, updatedAt: true },
    });
  }

  @Get('retailers/:retailerId/health')
  async retailerHealth(@Param('retailerId') retailerId: string) {
    const retailer = await this.prisma.retailer.findUnique({
      where: { id: retailerId },
      select: {
        id: true,
        name: true,
        status: true,
        listings: { select: { id: true } },
      },
    });
    if (!retailer) throw new NotFoundException('Retailer was not found.');

    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [outcomes, latestEvent] = await Promise.all([
      this.prisma.priceIngestionAudit.groupBy({
        by: ['outcome'],
        where: { retailerId, createdAt: { gte: since } },
        _count: { _all: true },
      }),
      this.prisma.priceIngestionAudit.findFirst({
        where: { retailerId },
        orderBy: { createdAt: 'desc' },
        select: { outcome: true, createdAt: true },
      }),
    ]);

    const accepted = outcomes.find((item) => item.outcome === 'ACCEPTED')?._count._all ?? 0;
    const duplicates = outcomes.find((item) => item.outcome === 'DUPLICATE')?._count._all ?? 0;

    return {
      retailer: { id: retailer.id, name: retailer.name, status: retailer.status },
      listingCount: retailer.listings.length,
      windowHours: 24,
      ingestion: {
        accepted,
        duplicates,
        total: accepted + duplicates,
        latestEvent,
      },
    };
  }
}
