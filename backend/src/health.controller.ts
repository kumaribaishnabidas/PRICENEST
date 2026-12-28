import { Controller, Get } from '@nestjs/common';
import { PrismaService } from './prisma/prisma.service';

@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async check(): Promise<{
    status: string;
    service: string;
    database: string;
    timestamp: string;
  }> {
    const databaseReady = await this.prisma.isDatabaseReady();

    return {
      status: databaseReady ? 'ok' : 'degraded',
      service: 'pricenest-api',
      database: databaseReady ? 'connected' : 'unavailable',
      timestamp: new Date().toISOString(),
    };
  }
}
