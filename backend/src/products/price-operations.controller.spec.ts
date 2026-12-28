import { NotFoundException } from '@nestjs/common';
import { PriceOperationsController } from './price-operations.controller';

describe('PriceOperationsController', () => {
  const prisma = {
    retailer: { findUnique: jest.fn() },
    priceIngestionAudit: { groupBy: jest.fn(), findFirst: jest.fn() },
  };
  const controller = new PriceOperationsController(prisma as never);

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.retailer.findUnique.mockResolvedValue({
      id: 'retailer-1',
      name: 'Retailer One',
      status: 'ACTIVE',
      listings: [{ id: 'listing-1' }, { id: 'listing-2' }],
    });
    prisma.priceIngestionAudit.groupBy.mockResolvedValue([
      { outcome: 'ACCEPTED', _count: { _all: 8 } },
      { outcome: 'DUPLICATE', _count: { _all: 2 } },
    ]);
    prisma.priceIngestionAudit.findFirst.mockResolvedValue({
      outcome: 'ACCEPTED',
      createdAt: new Date('2026-12-28T10:00:00.000Z'),
    });
  });

  it('returns aggregate health without exposing individual audit records', async () => {
    const result = await controller.retailerHealth('retailer-1');
    expect(result).toEqual({
      retailer: { id: 'retailer-1', name: 'Retailer One', status: 'ACTIVE' },
      listingCount: 2,
      windowHours: 24,
      ingestion: {
        accepted: 8,
        duplicates: 2,
        total: 10,
        latestEvent: {
          outcome: 'ACCEPTED',
          createdAt: new Date('2026-12-28T10:00:00.000Z'),
        },
      },
    });
    expect(prisma.priceIngestionAudit.groupBy).toHaveBeenCalledWith(expect.objectContaining({
      by: ['outcome'],
      where: expect.objectContaining({ retailerId: 'retailer-1' }),
    }));
  });

  it('returns zero counts when no events exist', async () => {
    prisma.priceIngestionAudit.groupBy.mockResolvedValue([]);
    prisma.priceIngestionAudit.findFirst.mockResolvedValue(null);
    const result = await controller.retailerHealth('retailer-1');
    expect(result.ingestion).toEqual({
      accepted: 0,
      duplicates: 0,
      total: 0,
      latestEvent: null,
    });
  });

  it('does not query audit data for an unknown retailer', async () => {
    prisma.retailer.findUnique.mockResolvedValue(null);
    await expect(controller.retailerHealth('missing')).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.priceIngestionAudit.groupBy).not.toHaveBeenCalled();
  });
});
