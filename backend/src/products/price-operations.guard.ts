import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { timingSafeEqual } from 'node:crypto';
import { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';

export interface OperationsAuthenticatedRequest extends Request {
  operationsActor?: { userId: string; role: 'REVIEWER' | 'ADMIN' };
}

@Injectable()
export class PriceOperationsGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<OperationsAuthenticatedRequest>();
    const authorization = request.headers.authorization;
    if (authorization?.startsWith('Bearer ')) {
      try {
        const payload = await this.jwt.verifyAsync<{ sub: string; email: string; type: string }>(
          authorization.slice(7),
          { secret: process.env.JWT_ACCESS_SECRET },
        );
        if (payload.type !== 'access' || !payload.sub || !payload.email) throw new Error('Invalid access token.');
        const operator = await this.prisma.operationsOperator.findUnique({
          where: { userId: payload.sub },
          select: { userId: true, role: true, active: true },
        });
        if (!operator || !operator.active) throw new Error('Operations operator access is not active.');
        request.operationsActor = { userId: operator.userId, role: operator.role };
        return true;
      } catch {
        throw new UnauthorizedException('Operations operator credentials are invalid or inactive.');
      }
    }

    // Retain machine-to-machine access for retailer integrations and automation.
    const supplied = request.headers['x-price-operations-key'];
    const configured = process.env.PRICE_OPERATIONS_API_KEY;
    if (typeof supplied !== 'string' || !configured || configured.length < 32) {
      throw new UnauthorizedException('Operations credentials are invalid.');
    }
    const actual = Buffer.from(supplied, 'utf8');
    const expected = Buffer.from(configured, 'utf8');
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
      throw new UnauthorizedException('Operations credentials are invalid.');
    }
    return true;
  }
}
