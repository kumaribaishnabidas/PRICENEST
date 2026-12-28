import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { JwtAccessGuard } from '../auth/jwt-access.guard';
import { ProductsController } from './products.controller';

@Module({
  imports: [JwtModule.register({})],
  controllers: [ProductsController],
  providers: [JwtAccessGuard],
})
export class ProductsModule {}
