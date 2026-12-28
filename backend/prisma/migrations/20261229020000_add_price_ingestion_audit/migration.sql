CREATE TYPE "PriceIngestionOutcome" AS ENUM ('ACCEPTED', 'DUPLICATE');

CREATE TABLE "PriceIngestionAudit" (
    "id" TEXT NOT NULL,
    "retailerId" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "externalObservationId" TEXT,
    "outcome" "PriceIngestionOutcome" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PriceIngestionAudit_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PriceIngestionAudit_retailerId_createdAt_idx"
    ON "PriceIngestionAudit"("retailerId", "createdAt");
CREATE INDEX "PriceIngestionAudit_listingId_createdAt_idx"
    ON "PriceIngestionAudit"("listingId", "createdAt");

ALTER TABLE "PriceIngestionAudit"
    ADD CONSTRAINT "PriceIngestionAudit_retailerId_fkey"
    FOREIGN KEY ("retailerId") REFERENCES "Retailer"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PriceIngestionAudit"
    ADD CONSTRAINT "PriceIngestionAudit_listingId_fkey"
    FOREIGN KEY ("listingId") REFERENCES "RetailerListing"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
