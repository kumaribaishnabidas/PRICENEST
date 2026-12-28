import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { JwtAccessGuard, AuthenticatedRequest } from '../auth/jwt-access.guard';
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

  @Get(':id')
  async getOne(@Param('id') id: string) {
    return this.prisma.product.findFirst({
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
  }

  @Get('listings/:listingId/history')
  async priceHistory(
    @Param('listingId') listingId: string,
    @Query('limit') limit?: string,
  ) {
    const take = Math.min(Math.max(Number(limit) || 30, 1), 100);
    return this.prisma.priceObservation.findMany({
      where: { listingId },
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

  @Post()
  @UseGuards(JwtAccessGuard)
  async create(@Body() body: CreateProductDto, @Req() req: AuthenticatedRequest) {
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
