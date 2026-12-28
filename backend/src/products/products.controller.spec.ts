import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ProductsController } from './products.controller';

describe('ProductsController customer resources', () => {
  const prisma = {
    wishlist: {
      findMany: jest.fn(),
      create: jest.fn(),
      findFirst: jest.fn(),
    },
    wishlistItem: {
      create: jest.fn(),
      findFirst: jest.fn(),
      delete: jest.fn(),
    },
    productVariant: { findFirst: jest.fn() },
    priceAlert: { findMany: jest.fn(), create: jest.fn() },
  };
  const controller = new ProductsController(prisma as never);
  const request = { user: { id: 'user-1', email: 'user@example.test' } } as never;

  beforeEach(() => jest.clearAllMocks());

  it('lists only the authenticated user wishlists', async () => {
    prisma.wishlist.findMany.mockResolvedValue([]);
    await controller.listWishlists(request);
    expect(prisma.wishlist.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId: 'user-1' },
    }));
  });

  it('creates a wishlist for the authenticated user', async () => {
    prisma.wishlist.create.mockResolvedValue({ id: 'wishlist-1' });
    await controller.createWishlist(request, { name: '  Saved items  ' });
    expect(prisma.wishlist.create).toHaveBeenCalledWith({
      data: { userId: 'user-1', name: 'Saved items' },
    });
  });

  it('does not add an item to another user wishlist', async () => {
    prisma.wishlist.findFirst.mockResolvedValue(null);
    await expect(
      controller.addWishlistItem(request, 'foreign-wishlist', { variantId: 'variant-1' }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.wishlistItem.create).not.toHaveBeenCalled();
  });

  it('rejects adding a duplicate wishlist variant', async () => {
    prisma.wishlist.findFirst.mockResolvedValue({ id: 'wishlist-1' });
    prisma.productVariant.findFirst.mockResolvedValue({ id: 'variant-1' });
    prisma.wishlistItem.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    await expect(
      controller.addWishlistItem(request, 'wishlist-1', { variantId: 'variant-1' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('does not delete an item from another user wishlist', async () => {
    prisma.wishlistItem.findFirst.mockResolvedValue(null);
    await expect(
      controller.removeWishlistItem(request, 'foreign-wishlist', 'item-1'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.wishlistItem.delete).not.toHaveBeenCalled();
  });

  it('lists only the authenticated user price alerts', async () => {
    prisma.priceAlert.findMany.mockResolvedValue([]);
    await controller.listPriceAlerts(request);
    expect(prisma.priceAlert.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId: 'user-1' },
    }));
  });

  it('creates an alert owned by the authenticated user for an active variant', async () => {
    prisma.productVariant.findFirst.mockResolvedValue({ id: 'variant-1' });
    prisma.priceAlert.create.mockResolvedValue({ id: 'alert-1' });
    await controller.createPriceAlert(request, {
      productVariantId: 'variant-1',
      targetAmount: 499.99,
      currency: 'INR',
    });
    expect(prisma.priceAlert.create).toHaveBeenCalledWith({
      data: {
        userId: 'user-1',
        productVariantId: 'variant-1',
        targetAmount: 499.99,
        currency: 'INR',
      },
    });
  });

  it('rejects alerts for inactive or missing variants', async () => {
    prisma.productVariant.findFirst.mockResolvedValue(null);
    await expect(
      controller.createPriceAlert(request, {
        productVariantId: 'missing',
        targetAmount: 100,
        currency: 'INR',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.priceAlert.create).not.toHaveBeenCalled();
  });
});
