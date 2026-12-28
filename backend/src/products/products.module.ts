import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { JwtAccessGuard } from '../auth/jwt-access.guard';
import { PriceIngestionController } from './price-ingestion.controller';
import { PriceIngestionGuard } from './price-ingestion.guard';
import { ProductsController } from './products.controller';

@Module({
  imports: [JwtModule.register({})],
  controllers: [ProductsController, PriceIngestionController],
  providers: [JwtAccessGuard, PriceIngestionGuard],
})
export class ProductsModule {}
