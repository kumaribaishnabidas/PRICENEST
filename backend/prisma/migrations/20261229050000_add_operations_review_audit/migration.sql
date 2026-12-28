CREATE TABLE "OperationsReviewAudit" (
    "id" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "previousStatus" TEXT NOT NULL,
    "newStatus" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OperationsReviewAudit_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "OperationsReviewAudit_entityType_entityId_createdAt_idx"
ON "OperationsReviewAudit"("entityType", "entityId", "createdAt");

CREATE INDEX "OperationsReviewAudit_createdAt_idx"
ON "OperationsReviewAudit"("createdAt");
