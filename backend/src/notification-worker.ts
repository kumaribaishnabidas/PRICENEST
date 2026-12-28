import 'reflect-metadata';
import { NotificationDeliveryStatus, Prisma, PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const batchSize = 20;
const maxAttempts = 5;
const pollIntervalMs = 5_000;

function getWebhookUrl(): URL {
  const configured = process.env.NOTIFICATION_WEBHOOK_URL;
  if (!configured) throw new Error('NOTIFICATION_WEBHOOK_URL must be configured.');
  const url = new URL(configured);
  const localHttp = url.protocol === 'http:' &&
    ['localhost', '127.0.0.1', '::1'].includes(url.hostname);
  if (url.protocol !== 'https:' && !localHttp) {
    throw new Error('Notification webhook must use HTTPS outside local development.');
  }
  if (!process.env.NOTIFICATION_WEBHOOK_TOKEN) {
    throw new Error('NOTIFICATION_WEBHOOK_TOKEN must be configured.');
  }
  return url;
}

async function claimBatch(): Promise<Array<{ id: string; attempts: number }>> {
  return prisma.$transaction(async (tx) => {
    await tx.alertNotification.updateMany({
      where: {
        status: NotificationDeliveryStatus.PROCESSING,
        attempts: { gte: maxAttempts },
        lockedAt: { lt: new Date(Date.now() - 10 * 60 * 1000) },
      },
      data: {
        status: NotificationDeliveryStatus.FAILED,
        nextAttemptAt: null,
        lockedAt: null,
        lastError: 'Worker lease expired after the final delivery attempt.',
      },
    });
    return tx.$queryRaw<Array<{ id: string; attempts: number }>>(Prisma.sql`
    UPDATE "AlertNotification"
    SET "status" = 'PROCESSING'::"NotificationDeliveryStatus",
        "attempts" = "attempts" + 1,
        "lockedAt" = NOW(),
        "lastError" = NULL,
        "updatedAt" = NOW()
    WHERE "id" IN (
      SELECT "id"
      FROM "AlertNotification"
      WHERE (
        "status" IN ('PENDING'::"NotificationDeliveryStatus", 'FAILED'::"NotificationDeliveryStatus")
        AND "attempts" < ${maxAttempts}
        AND ("nextAttemptAt" IS NULL OR "nextAttemptAt" <= NOW())
      ) OR (
        "status" = 'PROCESSING'::"NotificationDeliveryStatus"
        AND "lockedAt" < NOW() - INTERVAL '10 minutes'
        AND "attempts" < ${maxAttempts}
      )
      ORDER BY "createdAt" ASC
      FOR UPDATE SKIP LOCKED
      LIMIT ${batchSize}
    )
    RETURNING "id", "attempts"
  `);
  });
}

async function deliver(id: string, attempts: number, webhook: URL): Promise<void> {
  const record = await prisma.alertNotification.findUnique({
    where: { id },
    include: {
      user: { select: { id: true, email: true, fullName: true } },
      priceAlert: { select: { id: true, targetAmount: true, currency: true } },
    },
  });
  if (!record || record.status !== NotificationDeliveryStatus.PROCESSING) return;

  try {
    const response = await fetch(webhook, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${process.env.NOTIFICATION_WEBHOOK_TOKEN}`,
        'idempotency-key': record.id,
      },
      body: JSON.stringify({
        event: 'price_alert.triggered',
        notificationId: record.id,
        user: record.user,
        alert: {
          id: record.priceAlert.id,
          targetAmount: record.priceAlert.targetAmount.toString(),
          currency: record.priceAlert.currency,
        },
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      throw new Error(`Notification webhook returned HTTP ${response.status}.`);
    }

    await prisma.alertNotification.updateMany({
      where: { id, status: NotificationDeliveryStatus.PROCESSING },
      data: {
        status: NotificationDeliveryStatus.SENT,
        sentAt: new Date(),
        nextAttemptAt: null,
        lockedAt: null,
        lastError: null,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown delivery error.';
    const delayMs = Math.min(60 * 60 * 1000, 30_000 * 2 ** Math.max(0, attempts - 1));
    await prisma.alertNotification.updateMany({
      where: { id, status: NotificationDeliveryStatus.PROCESSING },
      data: {
        status: NotificationDeliveryStatus.FAILED,
        lastError: message.slice(0, 1000),
        nextAttemptAt: attempts >= maxAttempts ? null : new Date(Date.now() + delayMs),
        lockedAt: null,
      },
    });
  }
}

async function main(): Promise<void> {
  const webhook = getWebhookUrl();
  console.log('PRICENEST notification worker started.');
  let stopping = false;
  process.on('SIGINT', () => { stopping = true; });
  process.on('SIGTERM', () => { stopping = true; });

  try {
    while (!stopping) {
      const batch = await claimBatch();
      if (batch.length === 0) {
        await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
        continue;
      }
      await Promise.all(batch.map(async (item) => {
        try {
          await deliver(item.id, item.attempts, webhook);
        } catch (error) {
          // Leave the row leased; the stale-lease recovery path will retry it.
          console.error(
            `Notification processing failed for record ${item.id}:`,
            error instanceof Error ? error.message : 'Unknown processing error.',
          );
        }
      }));
    }
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch(async (error: unknown) => {
  console.error('Notification worker stopped:', error instanceof Error ? error.message : 'Unknown error.');
  await prisma.$disconnect();
  process.exitCode = 1;
});
