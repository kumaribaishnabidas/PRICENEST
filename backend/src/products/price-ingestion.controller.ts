import {
  BadRequestException,
  ConflictException,
  Body,
  Controller,
  NotFoundException,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { IsDateString, IsNumber, IsOptional, IsString, Matches, MaxLength, Min, MinLength } from 'class-validator';
import { Prisma } from '@prisma/client';
import { Throttle } from '@nestjs/throttler';
import { PrismaService } from '../prisma/prisma.service';
import { PriceIngestionGuard } from './price-ingestion.guard';

class CreatePriceObservationDto {
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount!: number;

  @IsString()
  @Matches(/^[A-Z]{3}$/)
  currency!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  availability?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  sourceLabel!: string;

  @IsDateString()
  observedAt!: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  shippingAmount?: number;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  externalObservationId?: string;
}

/**
 * Provider-only ingestion endpoint. Configure a high-entropy
 * PRICE_INGESTION_API_KEY before enabling this route.
 */
@Controller('integrations/price-observations')
@UseGuards(PriceIngestionGuard)
export class PriceIngestionController {
  constructor(private readonly prisma: PrismaService) {}

  @Post(':listingId')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async create(
    @Param('listingId') listingId: string,
    @Body() body: CreatePriceObservationDto,
  ) {
    const listing = await this.prisma.retailerListing.findUnique({
      where: { id: listingId },
      select: { id: true, retailerId: true, currency: true, productVariantId: true, verificationStatus: true },
    });
    if (!listing) throw new NotFoundException('Retailer listing was not found.');

    if (listing.verificationStatus !== 'VERIFIED') {
      throw new ConflictException('Price observations are accepted only for verified retailer listings.');
    }

    if (body.currency !== listing.currency) {
      throw new BadRequestException('Observation currency must match the retailer listing currency.');
    }

    const observedAt = new Date(body.observedAt);
    const externalObservationId = body.externalObservationId?.trim();
    if (externalObservationId !== undefined && externalObservationId.length === 0) {
      throw new BadRequestException('External observation ID cannot be blank.');
    }
    if (observedAt.getTime() > Date.now()) {
      throw new BadRequestException('Observation time cannot be in the future.');
    }

    if (externalObservationId) {
      const existing = await this.prisma.priceObservation.findFirst({
        where: {
          listingId: listing.id,
          externalObservationId: externalObservationId,
        },
      });
      if (existing) {
        await this.prisma.priceIngestionAudit.create({
          data: {
            retailerId: listing.retailerId,
            listingId: listing.id,
            externalObservationId,
            outcome: 'DUPLICATE',
          },
        });
        return { observation: existing, duplicate: true, alertsTriggered: 0, notificationsQueued: 0 };
      }
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
      const observation = await tx.priceObservation.create({
        data: {
          listingId: listing.id,
          amount: body.amount,
          currency: body.currency,
          availability: body.availability?.trim(),
          sourceLabel: body.sourceLabel.trim(),
          observedAt,
          ...(body.shippingAmount !== undefined ? { shippingAmount: body.shippingAmount } : {}),
          ...(externalObservationId ? { externalObservationId: externalObservationId } : {}),
        },
      });

      await tx.priceIngestionAudit.create({
        data: {
          retailerId: listing.retailerId,
          listingId: listing.id,
          externalObservationId,
          outcome: 'ACCEPTED',
        },
      });

      // Trigger matching alerts atomically with the price observation.
      // Notifications are intentionally handled by a separate delivery worker.
      const matchingAlerts = await tx.priceAlert.findMany({
        where: {
          productVariantId: listing.productVariantId,
          currency: body.currency,
          status: 'ACTIVE',
          targetAmount: { gte: body.amount },
        },
        select: { id: true, userId: true },
      });

      if (matchingAlerts.length > 0) {
        const alertIds = matchingAlerts.map((alert) => alert.id);
        await tx.priceAlert.updateMany({
          where: { id: { in: alertIds }, status: 'ACTIVE' },
          data: { status: 'TRIGGERED' },
        });
        await tx.alertNotification.createMany({
          data: matchingAlerts.map((alert) => ({
            userId: alert.userId,
            priceAlertId: alert.id,
          })),
          skipDuplicates: true,
        });
      }

      return {
        observation,
        alertsTriggered: matchingAlerts.length,
        notificationsQueued: matchingAlerts.length,
        duplicate: false,
      };
      });
    } catch (error) {
      if (
        externalObservationId &&
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const existing = await this.prisma.priceObservation.findFirst({
          where: {
            listingId: listing.id,
            externalObservationId: externalObservationId,
          },
        });
        if (existing) {
          await this.prisma.priceIngestionAudit.create({
            data: {
              retailerId: listing.retailerId,
              listingId: listing.id,
              externalObservationId,
              outcome: 'DUPLICATE',
            },
          });
          return { observation: existing, duplicate: true, alertsTriggered: 0, notificationsQueued: 0 };
        }
      }
      throw error;
    }
  }
}
