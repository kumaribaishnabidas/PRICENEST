import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { JwtAccessGuard } from '../auth/jwt-access.guard';
import { PriceIngestionController } from './price-ingestion.controller';
import { PriceIngestionGuard } from './price-ingestion.guard';
import { ProductsController } from './products.controller';
import { PriceOperationsController } from './price-operations.controller';
import { PriceOperationsGuard } from './price-operations.guard';

@Module({
  imports: [JwtModule.register({})],
  controllers: [ProductsController, PriceIngestionController, PriceOperationsController],
  providers: [JwtAccessGuard, PriceIngestionGuard, PriceOperationsGuard],
})
export class ProductsModule {}
