CREATE TYPE "ListingVerificationStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED');

ALTER TABLE "RetailerListing"
ADD COLUMN "verificationStatus" "ListingVerificationStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN "verificationReviewedAt" TIMESTAMP(3);

-- Preserve listings that were already in use before verification was introduced.
UPDATE "RetailerListing"
SET "verificationStatus" = 'VERIFIED',
    "verificationReviewedAt" = CURRENT_TIMESTAMP;

CREATE INDEX "RetailerListing_verificationStatus_createdAt_idx"
ON "RetailerListing"("verificationStatus", "createdAt");
