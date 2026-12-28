import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { JwtAccessGuard } from '../auth/jwt-access.guard';
import { PrismaService } from '../prisma/prisma.service';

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

@Controller('products')
export class ProductsController {
  constructor(private readonly prisma: PrismaService) {}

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

  @Get(':id')
  async getOne(@Param('id') id: string) {
    const product = await this.prisma.product.findFirst({
      where: { id, status: 'ACTIVE' },
      include: {
        variants: {
          include: {
            listings: {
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
