import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { PriceIngestionController } from './price-ingestion.controller';

describe('PriceIngestionController', () => {
  const tx = {
    priceObservation: { create: jest.fn() },
    priceAlert: { findMany: jest.fn(), updateMany: jest.fn() },
    alertNotification: { createMany: jest.fn() },
    priceIngestionAudit: { create: jest.fn() },
  };
  const prisma = {
    retailerListing: { findUnique: jest.fn() },
    priceObservation: { findFirst: jest.fn() },
    priceIngestionAudit: { create: jest.fn() },
    $transaction: jest.fn(),
  };
  const controller = new PriceIngestionController(prisma as never);
  const body = {
    amount: 450,
    currency: 'INR',
    sourceLabel: 'retailer-feed',
    observedAt: '2026-12-28T10:00:00.000Z',
  };

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.$transaction.mockImplementation(async (callback: (client: typeof tx) => unknown) => callback(tx));
    tx.priceObservation.create.mockResolvedValue({ id: 'observation-1' });
    prisma.priceObservation.findFirst.mockResolvedValue(null);
    tx.priceAlert.findMany.mockResolvedValue([
      { id: 'alert-1', userId: 'user-1' },
      { id: 'alert-2', userId: 'user-2' },
    ]);
    tx.priceAlert.updateMany.mockResolvedValue({ count: 2 });
    tx.alertNotification.createMany.mockResolvedValue({ count: 2 });
    tx.priceIngestionAudit.create.mockResolvedValue({ id: 'audit-1' });
    prisma.priceIngestionAudit.create.mockResolvedValue({ id: 'audit-duplicate-1' });
  });

  it('stores the observation and triggers matching alerts in one transaction', async () => {
    prisma.retailerListing.findUnique.mockResolvedValue({
      id: 'listing-1',
      retailerId: 'retailer-1',
      currency: 'INR',
      productVariantId: 'variant-1',
      verificationStatus: 'VERIFIED',
    });

    const result = await controller.create('listing-1', body);

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.priceObservation.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        listingId: 'listing-1',
        amount: 450,
        currency: 'INR',
      }),
    });
    expect(tx.priceIngestionAudit.create).toHaveBeenCalledWith({
      data: {
        retailerId: 'retailer-1',
        listingId: 'listing-1',
        externalObservationId: undefined,
        outcome: 'ACCEPTED',
      },
    });
    expect(tx.priceAlert.findMany).toHaveBeenCalledWith({
      where: {
        productVariantId: 'variant-1',
        currency: 'INR',
        status: 'ACTIVE',
        targetAmount: { gte: 450 },
      },
      select: { id: true, userId: true },
    });
    expect(tx.priceAlert.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['alert-1', 'alert-2'] }, status: 'ACTIVE' },
      data: { status: 'TRIGGERED' },
    });
    expect(tx.alertNotification.createMany).toHaveBeenCalledWith({
      data: [
        { userId: 'user-1', priceAlertId: 'alert-1' },
        { userId: 'user-2', priceAlertId: 'alert-2' },
      ],
      skipDuplicates: true,
    });
    expect(result).toEqual({
      observation: { id: 'observation-1' },
      alertsTriggered: 2,
      notificationsQueued: 2,
      duplicate: false,
    });
  });

  it('rejects price ingestion for a listing that has not been verified', async () => {
    prisma.retailerListing.findUnique.mockResolvedValue({
      id: 'listing-1', retailerId: 'retailer-1', currency: 'INR',
      productVariantId: 'variant-1', verificationStatus: 'PENDING',
    });
    await expect(controller.create('listing-1', body)).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects an observation whose currency differs from the listing', async () => {
    prisma.retailerListing.findUnique.mockResolvedValue({
      id: 'listing-1',
      retailerId: 'retailer-1',
      currency: 'USD',
      productVariantId: 'variant-1',
      verificationStatus: 'VERIFIED',
    });

    await expect(controller.create('listing-1', body)).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects unknown listings', async () => {
    prisma.retailerListing.findUnique.mockResolvedValue(null);
    await expect(controller.create('missing', body)).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('returns an existing observation for a repeated provider observation ID without triggering alerts again', async () => {
    prisma.retailerListing.findUnique.mockResolvedValue({
      id: 'listing-1',
      retailerId: 'retailer-1',
      currency: 'INR',
      productVariantId: 'variant-1',
      verificationStatus: 'VERIFIED',
    });
    prisma.priceObservation.findFirst.mockResolvedValue({ id: 'observation-existing' });

    const result = await controller.create('listing-1', {
      ...body,
      externalObservationId: 'provider-event-001',
    });

    expect(result).toEqual({
      observation: { id: 'observation-existing' },
      duplicate: true,
      alertsTriggered: 0,
      notificationsQueued: 0,
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.priceIngestionAudit.create).toHaveBeenCalledWith({
      data: {
        retailerId: 'retailer-1',
        listingId: 'listing-1',
        externalObservationId: 'provider-event-001',
        outcome: 'DUPLICATE',
      },
    });
  });

  it('persists the provider observation ID for a new observation', async () => {
    prisma.retailerListing.findUnique.mockResolvedValue({
      id: 'listing-1',
      retailerId: 'retailer-1',
      currency: 'INR',
      productVariantId: 'variant-1',
      verificationStatus: 'VERIFIED',
    });
    tx.priceAlert.findMany.mockResolvedValue([]);

    await controller.create('listing-1', {
      ...body,
      externalObservationId: 'provider-event-002',
    });

    expect(tx.priceObservation.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        externalObservationId: 'provider-event-002',
      }),
    });
  });

  it('rejects a blank provider observation ID', async () => {
    prisma.retailerListing.findUnique.mockResolvedValue({
      id: 'listing-1',
      retailerId: 'retailer-1',
      currency: 'INR',
      productVariantId: 'variant-1',
      verificationStatus: 'VERIFIED',
    });

    await expect(
      controller.create('listing-1', { ...body, externalObservationId: '   ' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
