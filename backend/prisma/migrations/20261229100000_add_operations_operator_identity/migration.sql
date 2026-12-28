CREATE TYPE "OperationsOperatorRole" AS ENUM ('REVIEWER', 'ADMIN');

CREATE TABLE "OperationsOperator" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "OperationsOperatorRole" NOT NULL DEFAULT 'REVIEWER',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "OperationsOperator_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OperationsOperator_userId_key" ON "OperationsOperator"("userId");

ALTER TABLE "OperationsOperator"
ADD CONSTRAINT "OperationsOperator_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "OperationsReviewAudit" ADD COLUMN "actorUserId" TEXT;

CREATE INDEX "OperationsReviewAudit_actorUserId_createdAt_idx"
ON "OperationsReviewAudit"("actorUserId", "createdAt");

ALTER TABLE "OperationsReviewAudit"
ADD CONSTRAINT "OperationsReviewAudit_actorUserId_fkey"
FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
