import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PriceOperationsController } from './price-operations.controller';

describe('PriceOperationsController', () => {
  const prisma = {
    retailer: { findUnique: jest.fn() },
    retailerListing: { findMany: jest.fn(), updateMany: jest.fn(), findUnique: jest.fn() },
    product: { findMany: jest.fn(), updateMany: jest.fn(), findUnique: jest.fn() },
    priceIngestionAudit: { groupBy: jest.fn(), findFirst: jest.fn() },
    operationsReviewAudit: { create: jest.fn(), findMany: jest.fn(), findUnique: jest.fn() },
    operationsOperator: { findMany: jest.fn(), findUnique: jest.fn(), create: jest.fn(), updateMany: jest.fn() },
    $transaction: jest.fn(),
  };
  const controller = new PriceOperationsController(prisma as never);
  const adminRequest = { operationsActor: { userId: 'admin-1', role: 'ADMIN' as const } };

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.$transaction.mockImplementation(async (callback: (tx: typeof prisma) => unknown) => callback(prisma));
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

  it('requires a named administrator to list operators', async () => {
    await expect(controller.listOperators({} as never)).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.operationsOperator.findMany).not.toHaveBeenCalled();
  });

  it('lists operators for a named administrator without exposing secrets', async () => {
    const request = { operationsActor: { userId: 'admin-1', role: 'ADMIN' as const } };
    prisma.operationsOperator.findMany.mockResolvedValue([{ userId: 'reviewer-1', role: 'REVIEWER', active: true }]);
    await expect(controller.listOperators(request as never)).resolves.toEqual([
      { userId: 'reviewer-1', role: 'REVIEWER', active: true },
    ]);
    expect(prisma.operationsOperator.findMany).toHaveBeenCalledWith(expect.objectContaining({
      select: expect.objectContaining({ user: { select: { email: true, fullName: true } } }),
    }));
  });

  it('creates an operator only for a named administrator', async () => {
    const request = { operationsActor: { userId: 'admin-1', role: 'ADMIN' as const } };
    prisma.operationsOperator.findUnique.mockResolvedValue(null);
    prisma.operationsOperator.create.mockResolvedValue({ userId: 'user-2', role: 'REVIEWER', active: true });
    await expect(controller.createOperator(request as never, { userId: ' user-2 ', role: 'REVIEWER' }))
      .resolves.toMatchObject({ userId: 'user-2', role: 'REVIEWER', active: true });
    expect(prisma.operationsOperator.create).toHaveBeenCalledWith(expect.objectContaining({
      data: { userId: 'user-2', role: 'REVIEWER', active: true },
    }));
  });

  it('rejects duplicate operator assignments', async () => {
    const request = { operationsActor: { userId: 'admin-1', role: 'ADMIN' as const } };
    prisma.operationsOperator.findUnique.mockResolvedValue({ userId: 'user-2' });
    await expect(controller.createOperator(request as never, { userId: 'user-2', role: 'ADMIN' }))
      .rejects.toBeInstanceOf(ConflictException);
    expect(prisma.operationsOperator.create).not.toHaveBeenCalled();
  });

  it('allows a named administrator to change an operator role or active state', async () => {
    const request = { operationsActor: { userId: 'admin-1', role: 'ADMIN' as const } };
    prisma.operationsOperator.updateMany.mockResolvedValue({ count: 1 });
    prisma.operationsOperator.findUnique.mockResolvedValue({ userId: 'user-2', role: 'ADMIN', active: false });
    await expect(controller.updateOperator(request as never, 'user-2', { role: 'ADMIN', active: false }))
      .resolves.toMatchObject({ userId: 'user-2', role: 'ADMIN', active: false });
    expect(prisma.operationsOperator.updateMany).toHaveBeenCalledWith({
      where: { userId: 'user-2' },
      data: { role: 'ADMIN', active: false },
    });
  });

  it('does not allow machine-key callers to manage operators', async () => {
    await expect(controller.createOperator({} as never, { userId: 'user-2', role: 'REVIEWER' }))
      .rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.operationsOperator.create).not.toHaveBeenCalled();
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

  it('lists only pending retailer listings', async () => {
    prisma.retailerListing.findMany.mockResolvedValue([{ id: 'listing-1', verificationStatus: 'PENDING' }]);
    await expect(controller.pendingListings()).resolves.toEqual([{ id: 'listing-1', verificationStatus: 'PENDING' }]);
    expect(prisma.retailerListing.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { verificationStatus: 'PENDING' },
      take: 50,
    }));
  });

  it('verifies a listing only while it is pending', async () => {
    prisma.retailerListing.updateMany.mockResolvedValue({ count: 1 });
    prisma.retailerListing.findUnique.mockResolvedValue({ id: 'listing-1', verificationStatus: 'VERIFIED' });
    await expect(controller.reviewListing('listing-1', { status: 'VERIFIED' }))
      .resolves.toMatchObject({ id: 'listing-1', verificationStatus: 'VERIFIED' });
    expect(prisma.retailerListing.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'listing-1', verificationStatus: 'PENDING' },
      data: expect.objectContaining({ verificationStatus: 'VERIFIED' }),
    }));
    expect(prisma.operationsReviewAudit.create).toHaveBeenCalledWith({
      data: {
        entityType: 'RETAILER_LISTING',
        entityId: 'listing-1',
        actorUserId: null,
        previousStatus: 'PENDING',
        newStatus: 'VERIFIED',
      },
    });
  });

  it('does not write an audit record when listing review is stale', async () => {
    prisma.retailerListing.updateMany.mockResolvedValue({ count: 0 });
    prisma.retailerListing.findUnique.mockResolvedValue({ id: 'listing-1' });
    await expect(controller.reviewListing('listing-1', { status: 'REJECTED' }))
      .rejects.toBeInstanceOf(ConflictException);
    expect(prisma.operationsReviewAudit.create).not.toHaveBeenCalled();
  });

  it('rejects a listing that is no longer pending verification', async () => {
    prisma.retailerListing.updateMany.mockResolvedValue({ count: 0 });
    prisma.retailerListing.findUnique.mockResolvedValue({ id: 'listing-1' });
    await expect(controller.reviewListing('listing-1', { status: 'REJECTED' }))
      .rejects.toBeInstanceOf(ConflictException);
  });

  it('returns not found for an unknown listing review request', async () => {
    prisma.retailerListing.updateMany.mockResolvedValue({ count: 0 });
    prisma.retailerListing.findUnique.mockResolvedValue(null);
    await expect(controller.reviewListing('missing', { status: 'VERIFIED' }))
      .rejects.toBeInstanceOf(NotFoundException);
  });

  it('lists only products awaiting review', async () => {
    prisma.product.findMany.mockResolvedValue([{ id: 'product-1', status: 'NEEDS_REVIEW' }]);
    const result = await controller.pendingProducts();
    expect(result).toEqual([{ id: 'product-1', status: 'NEEDS_REVIEW' }]);
    expect(prisma.product.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { status: 'NEEDS_REVIEW' },
      take: 50,
    }));
  });

  it.each(['0', '101', '1.5', 'abc'])('rejects invalid pending-review limit %s as a bad request', async (limit) => {
    await expect(controller.pendingProducts(limit)).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.product.findMany).not.toHaveBeenCalled();
  });

  it('returns explainable match candidates without merging products', async () => {
    prisma.product.findUnique.mockResolvedValue({
      id: 'source',
      name: 'Wireless Headphones X',
      brand: 'Acme Audio',
      category: 'Audio',
      variants: [{ gtin: '12345678', mpn: 'AA-X1' }],
    });
    prisma.product.findMany.mockResolvedValue([{
      id: 'candidate',
      name: 'Wireless-Headphones X',
      brand: 'ACME AUDIO',
      category: 'Audio',
      variants: [],
    }]);

    const result = await controller.productMatchCandidates('source');
    expect(result).toMatchObject({
      sourceProductId: 'source',
      automaticMerge: false,
      candidates: [{ productId: 'candidate', score: 80 }],
    });
    expect(prisma.product.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: { not: 'source' }, status: { in: ['ACTIVE', 'NEEDS_REVIEW'] } },
    }));
  });

  it('returns not found when the source product does not exist', async () => {
    prisma.product.findUnique.mockResolvedValue(null);
    await expect(controller.productMatchCandidates('missing')).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.product.findMany).not.toHaveBeenCalled();
  });

  it.each(['0', '251', '1.5', 'abc'])('rejects invalid match-candidate limit %s', async (limit) => {
    await expect(controller.productMatchCandidates('source', limit)).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.product.findUnique).not.toHaveBeenCalled();
  });

  it('returns a bounded review audit history filtered by entity', async () => {
    const audit = [{
      id: 'audit-1',
      entityType: 'PRODUCT',
      entityId: 'product-1',
      previousStatus: 'NEEDS_REVIEW',
      newStatus: 'ACTIVE',
      createdAt: new Date('2026-12-28T10:00:00.000Z'),
    }];
    prisma.operationsReviewAudit.findMany.mockResolvedValue(audit);
    await expect(controller.reviewAudits(adminRequest as never, 'PRODUCT', 'product-1', '20')).resolves.toEqual(audit);
    expect(prisma.operationsReviewAudit.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { entityType: 'PRODUCT', entityId: 'product-1' },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 20,
    }));
  });

  it.each(['0', '101', '1.5', 'abc'])('rejects invalid review audit limit %s', async (limit) => {
    await expect(controller.reviewAudits(adminRequest as never, undefined, undefined, limit)).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.operationsReviewAudit.findMany).not.toHaveBeenCalled();
  });


  it('uses a stable composite cursor for the next review-audit page', async () => {
    const cursorDate = new Date('2026-12-28T10:00:00.000Z');
    prisma.operationsReviewAudit.findUnique.mockResolvedValue({ id: 'audit-20', createdAt: cursorDate, entityType: 'PRODUCT', entityId: 'product-1' });
    prisma.operationsReviewAudit.findMany.mockResolvedValue([]);
    await controller.reviewAudits(adminRequest as never, 'PRODUCT', undefined, '20', 'audit-20');
    expect(prisma.operationsReviewAudit.findUnique).toHaveBeenCalledWith({
      where: { id: 'audit-20' },
      select: { id: true, createdAt: true, entityType: true, entityId: true },
    });
    expect(prisma.operationsReviewAudit.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        entityType: 'PRODUCT',
        OR: [
          { createdAt: { lt: cursorDate } },
          { createdAt: cursorDate, id: { lt: 'audit-20' } },
        ],
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 20,
    }));
  });


  it('rejects a cursor outside the requested audit filter', async () => {
    prisma.operationsReviewAudit.findUnique.mockResolvedValue({
      id: 'audit-listing',
      createdAt: new Date('2026-12-28T10:00:00.000Z'),
      entityType: 'RETAILER_LISTING',
      entityId: 'listing-1',
    });
    await expect(controller.reviewAudits(adminRequest as never, 'PRODUCT', 'product-1', undefined, 'audit-listing'))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.operationsReviewAudit.findMany).not.toHaveBeenCalled();
  });

  it('rejects an unknown review-audit cursor', async () => {
    prisma.operationsReviewAudit.findUnique.mockResolvedValue(null);
    await expect(controller.reviewAudits(adminRequest as never, undefined, undefined, undefined, 'missing'))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.operationsReviewAudit.findMany).not.toHaveBeenCalled();
  });

  it('rejects unsupported review audit entity types', async () => {
    await expect(controller.reviewAudits(adminRequest as never, 'USER')).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.operationsReviewAudit.findMany).not.toHaveBeenCalled();
  });

  it('restricts named reviewers from reading the operations audit trail', async () => {
    const request = { operationsActor: { userId: 'reviewer-1', role: 'REVIEWER' as const } };
    await expect(controller.reviewAudits(request as never)).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.operationsReviewAudit.findMany).not.toHaveBeenCalled();
    expect(prisma.operationsReviewAudit.findUnique).not.toHaveBeenCalled();
  });

  it('denies machine-key callers access to the operations audit trail', async () => {
    await expect(controller.reviewAudits({} as never)).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.operationsReviewAudit.findMany).not.toHaveBeenCalled();
    expect(prisma.operationsReviewAudit.findUnique).not.toHaveBeenCalled();
  });

  it('allows named administrators to read the operations audit trail', async () => {
    const request = { operationsActor: { userId: 'admin-1', role: 'ADMIN' as const } };
    prisma.operationsReviewAudit.findMany.mockResolvedValue([]);
    await expect(controller.reviewAudits(request as never)).resolves.toEqual([]);
    expect(prisma.operationsReviewAudit.findMany).toHaveBeenCalledWith(expect.objectContaining({
      select: expect.objectContaining({ actorUserId: true }),
    }));
  });

  it('publishes a product only when it is awaiting review', async () => {
    prisma.product.updateMany.mockResolvedValue({ count: 1 });
    prisma.product.findUnique.mockResolvedValue({
      id: 'product-1', name: 'Sample', status: 'ACTIVE',
    });
    await expect(controller.reviewProduct('product-1', { status: 'ACTIVE' }))
      .resolves.toMatchObject({ id: 'product-1', status: 'ACTIVE' });
    expect(prisma.product.updateMany).toHaveBeenCalledWith({
      where: { id: 'product-1', status: 'NEEDS_REVIEW' },
      data: { status: 'ACTIVE' },
    });
    expect(prisma.operationsReviewAudit.create).toHaveBeenCalledWith({
      data: {
        entityType: 'PRODUCT',
        entityId: 'product-1',
        actorUserId: null,
        previousStatus: 'NEEDS_REVIEW',
        newStatus: 'ACTIVE',
      },
    });
  });

  it('does not write an audit record when product review is stale', async () => {
    prisma.product.updateMany.mockResolvedValue({ count: 0 });
    prisma.product.findUnique.mockResolvedValue({ id: 'product-1' });
    await expect(controller.reviewProduct('product-1', { status: 'INACTIVE' }))
      .rejects.toBeInstanceOf(ConflictException);
    expect(prisma.operationsReviewAudit.create).not.toHaveBeenCalled();
  });

  it('rejects a product that is no longer awaiting review', async () => {
    prisma.product.updateMany.mockResolvedValue({ count: 0 });
    prisma.product.findUnique.mockResolvedValue({ id: 'product-1' });
    await expect(controller.reviewProduct('product-1', { status: 'INACTIVE' }))
      .rejects.toBeInstanceOf(ConflictException);
  });

  it('returns not found for an unknown product review request', async () => {
    prisma.product.updateMany.mockResolvedValue({ count: 0 });
    prisma.product.findUnique.mockResolvedValue(null);
    await expect(controller.reviewProduct('missing', { status: 'ACTIVE' }))
      .rejects.toBeInstanceOf(NotFoundException);
  });


  it('records the authenticated operator identity on a product review', async () => {
    prisma.product.updateMany.mockResolvedValue({ count: 1 });
    prisma.product.findUnique.mockResolvedValue({
      id: 'product-1',
      name: 'Sample product',
      status: 'ACTIVE',
    });
    const request = {
      operationsActor: { userId: 'operator-user-7', role: 'REVIEWER' as const },
    };
    await controller.reviewProduct('product-1', { status: 'ACTIVE' }, request as never);
    expect(prisma.operationsReviewAudit.create).toHaveBeenCalledWith({
      data: {
        entityType: 'PRODUCT',
        entityId: 'product-1',
        actorUserId: 'operator-user-7',
        previousStatus: 'NEEDS_REVIEW',
        newStatus: 'ACTIVE',
      },
    });
  });
});
