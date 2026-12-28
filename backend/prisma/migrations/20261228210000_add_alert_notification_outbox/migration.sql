CREATE TYPE "NotificationDeliveryStatus" AS ENUM ('PENDING', 'PROCESSING', 'SENT', 'FAILED');

CREATE TABLE "AlertNotification" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "priceAlertId" TEXT NOT NULL,
  "status" "NotificationDeliveryStatus" NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "lastError" TEXT,
  "nextAttemptAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
  "lockedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "sentAt" TIMESTAMP(3),

  CONSTRAINT "AlertNotification_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AlertNotification_priceAlertId_key" ON "AlertNotification"("priceAlertId");
CREATE INDEX "AlertNotification_status_createdAt_idx" ON "AlertNotification"("status", "createdAt");
CREATE INDEX "AlertNotification_status_nextAttemptAt_idx" ON "AlertNotification"("status", "nextAttemptAt");
CREATE INDEX "AlertNotification_status_lockedAt_idx" ON "AlertNotification"("status", "lockedAt");

ALTER TABLE "AlertNotification"
  ADD CONSTRAINT "AlertNotification_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AlertNotification"
  ADD CONSTRAINT "AlertNotification_priceAlertId_fkey"
  FOREIGN KEY ("priceAlertId") REFERENCES "PriceAlert"("id") ON DELETE CASCADE ON UPDATE CASCADE;
