import { Controller, Get, Param, Query } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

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
}
