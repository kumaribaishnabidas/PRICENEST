import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, NotFoundException, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { IsBoolean, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { PriceOperationsGuard } from './price-operations.guard';
import { findProductMatchCandidates } from './product-matching';
import { OperationsAuthenticatedRequest } from './price-operations.guard';


class CreateOperatorDto {
  @IsString()
  @MaxLength(128)
  userId!: string;

  @IsIn(['REVIEWER', 'ADMIN'])
  role!: 'REVIEWER' | 'ADMIN';
}

class UpdateOperatorDto {
  @IsIn(['REVIEWER', 'ADMIN'])
  @IsOptional()
  role?: 'REVIEWER' | 'ADMIN';

  @IsBoolean()
  @IsOptional()
  active?: boolean;
}

class ReviewListingDto {
  @IsString()
  @IsIn(['VERIFIED', 'REJECTED'])
  status!: 'VERIFIED' | 'REJECTED';
}

class ReviewProductDto {
  @IsString()
  @IsIn(['ACTIVE', 'INACTIVE'])
  status!: 'ACTIVE' | 'INACTIVE';
}

@Controller('integrations/operations')
@UseGuards(PriceOperationsGuard)
export class PriceOperationsController {
  constructor(private readonly prisma: PrismaService) {}

  private assertNamedAdmin(request: OperationsAuthenticatedRequest) {
    if (!request.operationsActor || request.operationsActor.role !== 'ADMIN') {
      throw new ForbiddenException('Only named operations administrators can manage operators.');
    }
  }

  @Get('operators')
  async listOperators(@Req() request: OperationsAuthenticatedRequest) {
    this.assertNamedAdmin(request);
    return this.prisma.operationsOperator.findMany({
      orderBy: { createdAt: 'asc' },
      select: {
        userId: true,
        role: true,
        active: true,
        createdAt: true,
        updatedAt: true,
        user: { select: { email: true, fullName: true } },
      },
    });
  }

  @Post('operators')
  async createOperator(
    @Req() request: OperationsAuthenticatedRequest,
    @Body() body: CreateOperatorDto,
  ) {
    this.assertNamedAdmin(request);
    const userId = body.userId.trim();
    if (!userId) throw new BadRequestException('userId is required.');
    const existing = await this.prisma.operationsOperator.findUnique({ where: { userId }, select: { userId: true } });
    if (existing) throw new ConflictException('This user is already an operations operator.');
    try {
      return await this.prisma.operationsOperator.create({
        data: { userId, role: body.role, active: true },
        select: { userId: true, role: true, active: true, createdAt: true, updatedAt: true },
      });
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'P2003') {
        throw new NotFoundException('User account was not found.');
      }
      if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') {
        throw new ConflictException('This user is already an operations operator.');
      }
      throw error;
    }
  }

  @Patch('operators/:userId')
  async updateOperator(
    @Req() request: OperationsAuthenticatedRequest,
    @Param('userId') userId: string,
    @Body() body: UpdateOperatorDto,
  ) {
    this.assertNamedAdmin(request);
    if (body.role === undefined && body.active === undefined) {
      throw new BadRequestException('At least one of role or active must be supplied.');
    }
    const result = await this.prisma.operationsOperator.updateMany({
      where: { userId },
      data: { ...(body.role !== undefined ? { role: body.role } : {}), ...(body.active !== undefined ? { active: body.active } : {}) },
    });
    if (result.count === 0) throw new NotFoundException('Operations operator was not found.');
    return this.prisma.operationsOperator.findUnique({
      where: { userId },
      select: { userId: true, role: true, active: true, createdAt: true, updatedAt: true },
    });
  }


  @Get('listings/pending-review')
  async pendingListings(@Query('limit') limitValue?: string) {
    const limit = limitValue === undefined ? 50 : Number(limitValue);
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
      throw new BadRequestException('limit must be an integer between 1 and 100.');
    }
    return this.prisma.retailerListing.findMany({
      where: { verificationStatus: 'PENDING' },
      orderBy: { createdAt: 'asc' },
      take: limit,
      select: {
        id: true,
        externalId: true,
        productUrl: true,
        titleAtSource: true,
        currency: true,
        createdAt: true,
        retailer: { select: { id: true, name: true, status: true } },
        variant: { select: { id: true, gtin: true, sku: true, product: { select: { id: true, name: true, brand: true } } } },
      },
    });
  }

  @Patch('listings/:listingId/review')
  async reviewListing(
    @Param('listingId') listingId: string,
    @Body() body: ReviewListingDto,
    @Req() request?: OperationsAuthenticatedRequest,
  ) {
    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.retailerListing.updateMany({
        where: { id: listingId, verificationStatus: 'PENDING' },
        data: { verificationStatus: body.status, verificationReviewedAt: new Date() },
      });
      if (result.count === 1) {
        await tx.operationsReviewAudit.create({
          data: {
            entityType: 'RETAILER_LISTING',
            entityId: listingId,
            actorUserId: request?.operationsActor?.userId ?? null,
            previousStatus: 'PENDING',
            newStatus: body.status,
          },
        });
      }
      return result;
    });
    if (updated.count === 0) {
      const listing = await this.prisma.retailerListing.findUnique({ where: { id: listingId }, select: { id: true } });
      if (!listing) throw new NotFoundException('Retailer listing was not found.');
      throw new ConflictException('Retailer listing is no longer awaiting verification.');
    }
    return this.prisma.retailerListing.findUnique({
      where: { id: listingId },
      select: { id: true, verificationStatus: true, verificationReviewedAt: true },
    });
  }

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

  @Get('products/:productId/match-candidates')
  async productMatchCandidates(
    @Param('productId') productId: string,
    @Query('limit') limitValue?: string,
  ) {
    const limit = limitValue === undefined ? 100 : Number(limitValue);
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 250) {
      throw new BadRequestException('limit must be an integer between 1 and 250.');
    }

    const source = await this.prisma.product.findUnique({
      where: { id: productId },
      select: {
        id: true,
        name: true,
        brand: true,
        category: true,
        variants: { select: { gtin: true, mpn: true, attributes: true } },
      },
    });
    if (!source) throw new NotFoundException('Product was not found.');

    const candidates = await this.prisma.product.findMany({
      where: {
        id: { not: productId },
        status: { in: ['ACTIVE', 'NEEDS_REVIEW'] },
      },
      take: limit,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        brand: true,
        category: true,
        variants: { select: { gtin: true, mpn: true, attributes: true } },
      },
    });

    return {
      sourceProductId: productId,
      automaticMerge: false,
      candidates: findProductMatchCandidates(source, candidates),
    };
  }

  @Patch('products/:productId/review')
  async reviewProduct(
    @Param('productId') productId: string,
    @Body() body: ReviewProductDto,
    @Req() request?: OperationsAuthenticatedRequest,
  ) {
    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.product.updateMany({
        where: { id: productId, status: 'NEEDS_REVIEW' },
        data: { status: body.status },
      });
      if (result.count === 1) {
        await tx.operationsReviewAudit.create({
          data: {
            entityType: 'PRODUCT',
            entityId: productId,
            actorUserId: request?.operationsActor?.userId ?? null,
            previousStatus: 'NEEDS_REVIEW',
            newStatus: body.status,
          },
        });
      }
      return result;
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

  @Get('review-audits')
  async reviewAudits(
    @Req() request: OperationsAuthenticatedRequest,
    @Query('entityType') entityTypeValue?: string,
    @Query('entityId') entityId?: string,
    @Query('limit') limitValue?: string,
    @Query('cursor') cursor?: string,
  ) {
    if (!request.operationsActor || request.operationsActor.role !== 'ADMIN') {
      throw new ForbiddenException('Only operations administrators can read the review audit trail.');
    }
    const limit = limitValue === undefined ? 50 : Number(limitValue);
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
      throw new BadRequestException('limit must be an integer between 1 and 100.');
    }
    if (entityTypeValue !== undefined && !['PRODUCT', 'RETAILER_LISTING'].includes(entityTypeValue)) {
      throw new BadRequestException('entityType must be PRODUCT or RETAILER_LISTING.');
    }
    if (entityId !== undefined && (entityId.trim().length === 0 || entityId.length > 128)) {
      throw new BadRequestException('entityId must contain between 1 and 128 characters.');
    }
    if (cursor !== undefined && (cursor.trim().length === 0 || cursor.length > 128)) {
      throw new BadRequestException('cursor must contain between 1 and 128 characters.');
    }
    const cursorRecord = cursor
      ? await this.prisma.operationsReviewAudit.findUnique({
          where: { id: cursor },
          select: { id: true, createdAt: true, entityType: true, entityId: true },
        })
      : null;
    if (cursor && !cursorRecord) {
      throw new BadRequestException('cursor does not identify an existing review audit record.');
    }
    if (
      cursorRecord &&
      ((entityTypeValue && cursorRecord.entityType !== entityTypeValue) ||
        (entityId && cursorRecord.entityId !== entityId))
    ) {
      throw new BadRequestException('cursor does not belong to the requested audit filter.');
    }
    return this.prisma.operationsReviewAudit.findMany({
      where: {
        ...(entityTypeValue ? { entityType: entityTypeValue } : {}),
        ...(entityId ? { entityId } : {}),
        ...(cursorRecord ? {
          OR: [
            { createdAt: { lt: cursorRecord.createdAt } },
            { createdAt: cursorRecord.createdAt, id: { lt: cursorRecord.id } },
          ],
        } : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
      select: {
        id: true,
        actorUserId: true,
        entityType: true,
        entityId: true,
        previousStatus: true,
        newStatus: true,
        createdAt: true,
      },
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
