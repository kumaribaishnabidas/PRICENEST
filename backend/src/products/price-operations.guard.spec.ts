import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { PriceOperationsGuard } from './price-operations.guard';

describe('PriceOperationsGuard', () => {
  const guard = new PriceOperationsGuard();
  const context = (key: string) => ({
    switchToHttp: () => ({ getRequest: () => ({ headers: { 'x-price-operations-key': key } }) }),
  }) as unknown as ExecutionContext;

  afterEach(() => { delete process.env.PRICE_OPERATIONS_API_KEY; });

  it('accepts the configured high-entropy operations key', () => {
    process.env.PRICE_OPERATIONS_API_KEY = 'x'.repeat(48);
    expect(guard.canActivate(context('x'.repeat(48)))).toBe(true);
  });

  it('rejects a missing or short configured key', () => {
    process.env.PRICE_OPERATIONS_API_KEY = 'short';
    expect(() => guard.canActivate(context('short'))).toThrow(UnauthorizedException);
  });

  it('rejects an incorrect key', () => {
    process.env.PRICE_OPERATIONS_API_KEY = 'x'.repeat(48);
    expect(() => guard.canActivate(context('y'.repeat(48)))).toThrow(UnauthorizedException);
  });
});
