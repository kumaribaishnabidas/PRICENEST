ALTER TABLE "PriceObservation"
ADD COLUMN "externalObservationId" TEXT;

CREATE UNIQUE INDEX "PriceObservation_listingId_externalObservationId_key"
ON "PriceObservation"("listingId", "externalObservationId");
