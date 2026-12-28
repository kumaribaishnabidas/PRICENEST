import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ProductsController } from './products.controller';

@Module({
  imports: [JwtModule.register({})],
  controllers: [ProductsController],
})
export class ProductsModule {}
