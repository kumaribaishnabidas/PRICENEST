import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { PriceOperationsGuard } from './price-operations.guard';

describe('PriceOperationsGuard', () => {
  const jwt = { verifyAsync: jest.fn() };
  const prisma = { operationsOperator: { findUnique: jest.fn() } };
  const guard = new PriceOperationsGuard(jwt as never, prisma as never);
  const context = (headers: Record<string, string>) => ({
    switchToHttp: () => ({ getRequest: () => ({ headers }) }),
  }) as unknown as ExecutionContext;

  beforeEach(() => {
    jwt.verifyAsync.mockReset();
    prisma.operationsOperator.findUnique.mockReset();
  });

  afterEach(() => { delete process.env.PRICE_OPERATIONS_API_KEY; });

  it('accepts the configured high-entropy machine operations key', async () => {
    process.env.PRICE_OPERATIONS_API_KEY = 'x'.repeat(48);
    await expect(guard.canActivate(context({ 'x-price-operations-key': 'x'.repeat(48) }))).resolves.toBe(true);
  });

  it('rejects a missing or short configured machine key', async () => {
    process.env.PRICE_OPERATIONS_API_KEY = 'short';
    await expect(guard.canActivate(context({ 'x-price-operations-key': 'short' }))).rejects.toThrow(UnauthorizedException);
  });

  it('rejects an incorrect machine key', async () => {
    process.env.PRICE_OPERATIONS_API_KEY = 'x'.repeat(48);
    await expect(guard.canActivate(context({ 'x-price-operations-key': 'y'.repeat(48) }))).rejects.toThrow(UnauthorizedException);
  });

  it('accepts an active named operator and attaches their identity', async () => {
    jwt.verifyAsync.mockResolvedValue({ sub: 'user-1', email: 'operator@example.test', type: 'access' });
    prisma.operationsOperator.findUnique.mockResolvedValue({ userId: 'user-1', role: 'ADMIN', active: true });
    const request = { headers: { authorization: 'Bearer valid-access-token' } };
    const ctx = { switchToHttp: () => ({ getRequest: () => request }) } as unknown as ExecutionContext;
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(request).toHaveProperty('operationsActor', { userId: 'user-1', role: 'ADMIN' });
  });

  it('rejects users who are not provisioned as active operators', async () => {
    jwt.verifyAsync.mockResolvedValue({ sub: 'user-2', email: 'user@example.test', type: 'access' });
    prisma.operationsOperator.findUnique.mockResolvedValue(null);
    const ctx = context({ authorization: 'Bearer valid-access-token' });
    await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
  });
});
