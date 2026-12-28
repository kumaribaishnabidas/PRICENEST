import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { PriceIngestionGuard } from './price-ingestion.guard';

describe('PriceIngestionGuard', () => {
  const prisma = { retailerListing: { findUnique: jest.fn() } };
  const guard = new PriceIngestionGuard(prisma as never);
  const retailerId = 'retailer-abc123';
  const envName = 'PRICE_INGESTION_API_KEY_RETAILER_ABC123';
  const key = 'a'.repeat(48);
  const context = (listingId = 'listing-1', suppliedKey = key) => ({
    switchToHttp: () => ({
      getRequest: () => ({
        params: { listingId },
        headers: { 'x-price-ingestion-key': suppliedKey },
      }),
    }),
  }) as unknown as ExecutionContext;

  beforeEach(() => {
    jest.clearAllMocks();
    delete process.env[envName];
    delete process.env[`${envName}_PREVIOUS`];
    delete process.env.PRICE_INGESTION_API_KEY;
    delete process.env.PRICE_INGESTION_ALLOW_LEGACY_SHARED_KEY;
    prisma.retailerListing.findUnique.mockResolvedValue({
      retailer: { id: retailerId, status: 'ACTIVE' },
    });
  });

  afterAll(() => {
    delete process.env[envName];
    delete process.env[`${envName}_PREVIOUS`];
    delete process.env.PRICE_INGESTION_API_KEY;
    delete process.env.PRICE_INGESTION_ALLOW_LEGACY_SHARED_KEY;
  });

  it('accepts the credential configured for the listing retailer', async () => {
    process.env[envName] = key;
    await expect(guard.canActivate(context())).resolves.toBe(true);
    expect(prisma.retailerListing.findUnique).toHaveBeenCalledWith({
      where: { id: 'listing-1' },
      select: { retailer: { select: { id: true, status: true } } },
    });
  });


  it('accepts the previous retailer credential during a controlled rotation', async () => {
    process.env[envName] = 'c'.repeat(48);
    process.env[`${envName}_PREVIOUS`] = key;
    await expect(guard.canActivate(context())).resolves.toBe(true);
  });

  it('rejects a previous credential when it is not configured', async () => {
    process.env[envName] = 'c'.repeat(48);
    await expect(guard.canActivate(context())).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects a credential belonging to another retailer', async () => {
    process.env[envName] = key;
    await expect(guard.canActivate(context('listing-1', 'b'.repeat(48))))
      .rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects requests when the retailer has no scoped credential', async () => {
    process.env.PRICE_INGESTION_API_KEY = key;
    await expect(guard.canActivate(context())).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('allows the legacy shared key only when the migration flag is explicitly enabled', async () => {
    process.env.PRICE_INGESTION_API_KEY = key;
    process.env.PRICE_INGESTION_ALLOW_LEGACY_SHARED_KEY = 'true';
    await expect(guard.canActivate(context())).resolves.toBe(true);
  });

  it('rejects listings belonging to paused retailers', async () => {
    process.env[envName] = key;
    prisma.retailerListing.findUnique.mockResolvedValue({
      retailer: { id: retailerId, status: 'PAUSED' },
    });
    await expect(guard.canActivate(context())).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
