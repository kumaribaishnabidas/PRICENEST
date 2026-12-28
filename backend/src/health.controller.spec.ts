import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('reports API and database readiness when the database is reachable', async () => {
    const prisma = { isDatabaseReady: jest.fn().mockResolvedValue(true) };
    const controller = new HealthController(prisma as never);
    const result = await controller.check();
    expect(result.status).toBe('ok');
    expect(result.database).toBe('connected');
    expect(result.service).toBe('pricenest-api');
  });

  it('reports degraded status when the database is unavailable', async () => {
    const prisma = { isDatabaseReady: jest.fn().mockResolvedValue(false) };
    const controller = new HealthController(prisma as never);
    const result = await controller.check();
    expect(result.status).toBe('degraded');
    expect(result.database).toBe('unavailable');
  });
});