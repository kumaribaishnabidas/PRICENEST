import { Controller, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PriceOperationsGuard } from './price-operations.guard';

@Controller('integrations/operations')
@UseGuards(PriceOperationsGuard)
export class PriceOperationsController {
  constructor(private readonly prisma: PrismaService) {}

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
