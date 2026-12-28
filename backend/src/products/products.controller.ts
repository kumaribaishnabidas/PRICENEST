import {
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { IsNumber, IsObject, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { AuthenticatedRequest, JwtAccessGuard } from '../auth/jwt-access.guard';
import { Req } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

class CreateProductVariantDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  sku?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{8,14}$/)
  gtin?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  mpn?: string;

  @IsOptional()
  @IsObject()
  attributes?: Prisma.InputJsonValue;
}

class CreateProductDto {
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  brand?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;
}

class CreateWishlistDto {
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name!: string;
}

class AddWishlistItemDto {
  @IsString()
  @MinLength(1)
  variantId!: string;
}

class CreatePriceAlertDto {
  @IsString()
  @MinLength(1)
  productVariantId!: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(9999999999.99)
  targetAmount!: number;

  @IsString()
  @Matches(/^[A-Z]{3}$/)
  currency!: string;
}

@Controller('products')
export class ProductsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('me/wishlists')
  @UseGuards(JwtAccessGuard)
  async listWishlists(@Req() request: AuthenticatedRequest) {
    return this.prisma.wishlist.findMany({
      where: { userId: request.user.id },
      orderBy: { createdAt: 'desc' },
      include: { items: { orderBy: { addedAt: 'desc' } } },
    });
  }

  @Post('me/wishlists')
  @UseGuards(JwtAccessGuard)
  async createWishlist(@Req() request: AuthenticatedRequest, @Body() body: CreateWishlistDto) {
    return this.prisma.wishlist.create({
      data: { userId: request.user.id, name: body.name.trim() },
    });
  }

  @Post('me/wishlists/:wishlistId/items')
  @UseGuards(JwtAccessGuard)
  async addWishlistItem(
    @Req() request: AuthenticatedRequest,
    @Param('wishlistId') wishlistId: string,
    @Body() body: AddWishlistItemDto,
  ) {
    const wishlist = await this.prisma.wishlist.findFirst({
      where: { id: wishlistId, userId: request.user.id },
      select: { id: true },
    });
    if (!wishlist) throw new NotFoundException('Wishlist was not found.');
    const variant = await this.prisma.productVariant.findFirst({
      where: { id: body.variantId, product: { status: 'ACTIVE' } },
      select: { id: true },
    });
    if (!variant) throw new NotFoundException('Active product variant was not found.');
    try {
      return await this.prisma.wishlistItem.create({
        data: { wishlistId, variantId: variant.id },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('This variant is already in the wishlist.');
      }
      throw error;
    }
  }

  @Delete('me/wishlists/:wishlistId/items/:itemId')
  @UseGuards(JwtAccessGuard)
  async removeWishlistItem(
    @Req() request: AuthenticatedRequest,
    @Param('wishlistId') wishlistId: string,
    @Param('itemId') itemId: string,
  ) {
    const item = await this.prisma.wishlistItem.findFirst({
      where: { id: itemId, wishlistId, wishlist: { userId: request.user.id } },
      select: { id: true },
    });
    if (!item) throw new NotFoundException('Wishlist item was not found.');
    await this.prisma.wishlistItem.delete({ where: { id: item.id } });
    return { deleted: true };
  }

  @Get('me/notifications')
  @UseGuards(JwtAccessGuard)
  async listNotifications(@Req() request: AuthenticatedRequest) {
    return this.prisma.alertNotification.findMany({
      where: { userId: request.user.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: {
        id: true,
        priceAlertId: true,
        status: true,
        attempts: true,
        lastError: true,
        createdAt: true,
        updatedAt: true,
        sentAt: true,
      },
    });
  }

  @Patch('me/price-alerts/:alertId/pause')
  @UseGuards(JwtAccessGuard)
  async pausePriceAlert(
    @Req() request: AuthenticatedRequest,
    @Param('alertId') alertId: string,
  ) {
    const result = await this.prisma.priceAlert.updateMany({
      where: { id: alertId, userId: request.user.id, status: 'ACTIVE' },
      data: { status: 'PAUSED' },
    });
    if (result.count === 0) throw new NotFoundException('Active price alert was not found.');
    return this.prisma.priceAlert.findFirst({ where: { id: alertId, userId: request.user.id } });
  }

  @Patch('me/price-alerts/:alertId/resume')
  @UseGuards(JwtAccessGuard)
  async resumePriceAlert(
    @Req() request: AuthenticatedRequest,
    @Param('alertId') alertId: string,
  ) {
    const result = await this.prisma.priceAlert.updateMany({
      where: { id: alertId, userId: request.user.id, status: 'PAUSED' },
      data: { status: 'ACTIVE' },
    });
    if (result.count === 0) throw new NotFoundException('Paused price alert was not found.');
    return this.prisma.priceAlert.findFirst({ where: { id: alertId, userId: request.user.id } });
  }

  @Patch('me/price-alerts/:alertId/archive')
  @UseGuards(JwtAccessGuard)
  async archivePriceAlert(
    @Req() request: AuthenticatedRequest,
    @Param('alertId') alertId: string,
  ) {
    const result = await this.prisma.priceAlert.updateMany({
      where: {
        id: alertId,
        userId: request.user.id,
        status: { in: ['ACTIVE', 'PAUSED', 'TRIGGERED'] },
      },
      data: { status: 'ARCHIVED' },
    });
    if (result.count === 0) throw new NotFoundException('Archivable price alert was not found.');
    return this.prisma.priceAlert.findFirst({ where: { id: alertId, userId: request.user.id } });
  }

  @Get('me/price-alerts')
  @UseGuards(JwtAccessGuard)
  async listPriceAlerts(@Req() request: AuthenticatedRequest) {
    return this.prisma.priceAlert.findMany({
      where: { userId: request.user.id },
      orderBy: { createdAt: 'desc' },
    });
  }

  @Post('me/price-alerts')
  @UseGuards(JwtAccessGuard)
  async createPriceAlert(
    @Req() request: AuthenticatedRequest,
    @Body() body: CreatePriceAlertDto,
  ) {
    const variant = await this.prisma.productVariant.findFirst({
      where: { id: body.productVariantId, product: { status: 'ACTIVE' } },
      select: { id: true },
    });
    if (!variant) throw new NotFoundException('Active product variant was not found.');
    return this.prisma.priceAlert.create({
      data: {
        userId: request.user.id,
        productVariantId: variant.id,
        targetAmount: body.targetAmount,
        currency: body.currency,
      },
    });
  }

  @Get()
  async search(
    @Query('q') query?: string,
    @Query('category') category?: string,
    @Query('limit') limit?: string,
  ) {
    const take = Math.min(Math.max(Number(limit) || 20, 1), 50);
    const q = query?.trim();

    return this.prisma.product.findMany({
      where: {
        status: 'ACTIVE',
        ...(category ? { category: { equals: category, mode: 'insensitive' } } : {}),
        ...(q ? {
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { brand: { contains: q, mode: 'insensitive' } },
            { description: { contains: q, mode: 'insensitive' } },
          ],
        } : {}),
      },
      take,
      orderBy: { name: 'asc' },
      include: {
        variants: {
          include: {
            listings: {
              where: { verificationStatus: 'VERIFIED', retailer: { status: 'ACTIVE' } },
              include: {
                retailer: { select: { id: true, name: true, websiteUrl: true } },
                observations: { orderBy: { observedAt: 'desc' }, take: 1 },
              },
            },
          },
        },
      },
    });
  }

  @Get('listings/:listingId/history')
  async priceHistory(
    @Param('listingId') listingId: string,
    @Query('limit') limit?: string,
  ) {
    const listing = await this.prisma.retailerListing.findFirst({
      where: {
        id: listingId,
        verificationStatus: 'VERIFIED',
        retailer: { status: 'ACTIVE' },
        variant: { product: { status: 'ACTIVE' } },
      },
      select: { id: true },
    });
    if (!listing) throw new NotFoundException('Product listing was not found.');

    const take = Math.min(Math.max(Number(limit) || 30, 1), 100);
    return this.prisma.priceObservation.findMany({
      where: { listingId: listing.id },
      orderBy: { observedAt: 'desc' },
      take,
      select: {
        id: true,
        amount: true,
        currency: true,
        availability: true,
        sourceLabel: true,
        observedAt: true,
        collectedAt: true,
        shippingAmount: true,
      },
    });
  }

  /**
   * Compare the latest known observation for each active retailer listing
   * of one exact product variant. Prices are never mixed across currencies.
   */
  @Get('variants/:variantId/compare')
  async compareVariant(@Param('variantId') variantId: string) {
    const variant = await this.prisma.productVariant.findFirst({
      where: { id: variantId, product: { status: 'ACTIVE' } },
      select: {
        id: true,
        sku: true,
        gtin: true,
        mpn: true,
        attributes: true,
        product: { select: { id: true, name: true, brand: true } },
      },
    });
    if (!variant) throw new NotFoundException('Active product variant was not found.');

    const listings = await this.prisma.retailerListing.findMany({
      where: {
        productVariantId: variantId,
        verificationStatus: 'VERIFIED',
        retailer: { status: 'ACTIVE' },
      },
      include: {
        retailer: { select: { id: true, name: true, websiteUrl: true } },
        observations: { orderBy: { observedAt: 'desc' }, take: 1 },
      },
    });

    const now = Date.now();
    const comparisons = listings
      .filter((listing) => listing.observations.length > 0)
      .map((listing) => {
        const latest = listing.observations[0];
        const ageMs = now - latest.observedAt.getTime();
        return {
          listingId: listing.id,
          retailer: listing.retailer,
          productUrl: listing.productUrl,
          titleAtSource: listing.titleAtSource,
          currency: latest.currency,
          amount: latest.amount,
          shippingAmount: latest.shippingAmount,
          totalAmount: latest.amount.plus(latest.shippingAmount ?? new Prisma.Decimal(0)),
          availability: latest.availability,
          sourceLabel: latest.sourceLabel,
          observedAt: latest.observedAt,
          collectedAt: latest.collectedAt,
          ageMinutes: ageMs >= 0 ? Math.floor(ageMs / 60_000) : null,
          isFresh: ageMs >= 0 && ageMs <= 24 * 60 * 60 * 1000,
        };
      });

    const currencies = [...new Set(comparisons.map((item) => item.currency))];
    return {
      variant,
      freshnessThresholdHours: 24,
      currencyGroups: currencies.map((currency) => ({
        currency,
        offers: comparisons
          .filter((item) => item.currency === currency)
          .sort((a, b) => a.totalAmount.comparedTo(b.totalAmount)),
      })),
      listingsWithoutObservations: listings.length - comparisons.length,
    };
  }

  @Get(':id')
  async getOne(@Param('id') id: string) {
    const product = await this.prisma.product.findFirst({
      where: { id, status: 'ACTIVE' },
      include: {
        variants: {
          include: {
            listings: {
              where: { verificationStatus: 'VERIFIED', retailer: { status: 'ACTIVE' } },
              include: {
                retailer: { select: { id: true, name: true, websiteUrl: true } },
                observations: { orderBy: { observedAt: 'desc' }, take: 20 },
              },
            },
          },
        },
      },
    });
    if (!product) throw new NotFoundException('Product was not found.');
    return product;
  }

  @Post(':productId/variants')
  @UseGuards(JwtAccessGuard)
  async createVariant(
    @Param('productId') productId: string,
    @Body() body: CreateProductVariantDto,
  ) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      select: { id: true },
    });
    if (!product) throw new NotFoundException('Product was not found.');

    const gtin = body.gtin?.trim() || undefined;
    if (gtin) {
      const existing = await this.prisma.productVariant.findFirst({
        where: { gtin },
        select: { id: true },
      });
      if (existing) {
        throw new ConflictException('A product variant with this GTIN already exists.');
      }
    }

    try {
      return await this.prisma.productVariant.create({
        data: {
          productId,
          sku: body.sku?.trim() || null,
          gtin,
          mpn: body.mpn?.trim() || null,
          attributes: body.attributes,
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('A product variant with this GTIN already exists.');
      }
      throw error;
    }
  }

  @Post()
  @UseGuards(JwtAccessGuard)
  async create(@Body() body: CreateProductDto) {
    return this.prisma.product.create({
      data: {
        name: body.name.trim(),
        brand: body.brand?.trim(),
        description: body.description?.trim(),
        category: body.category?.trim(),
        status: 'NEEDS_REVIEW',
      },
    });
  }
}
