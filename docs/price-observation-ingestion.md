# Price observation ingestion

PRICENEST accepts price observations from trusted provider-side integrations through a dedicated API route. This endpoint is not intended for browser or mobile clients.

## Authentication

Set `PRICE_INGESTION_API_KEY` in the backend environment to a randomly generated secret containing at least 32 characters. Keep it in the provider's secret manager and never commit the real value.

Send the secret in the `X-Price-Ingestion-Key` header. Requests are rejected when the secret is missing, too short, or does not match.

## Endpoint

`POST /api/v1/integrations/price-observations/:listingId`

Example request:

```http
POST /api/v1/integrations/price-observations/listing_123
Content-Type: application/json
X-Price-Ingestion-Key: <configured-secret>
```

```json
{
  "amount": 1299.00,
  "currency": "INR",
  "availability": "IN_STOCK",
  "sourceLabel": "Approved retailer feed",
  "observedAt": "2026-12-28T10:30:00.000Z",
  "shippingAmount": 40.00
}
```

## Validation and data integrity

- Amount must be greater than zero and use no more than two decimal places.
- Currency must be a three-letter uppercase code and must match the retailer listing's configured currency.
- Observation timestamps cannot be in the future.
- Shipping amount is optional and cannot be negative.
- The listing must already exist.
- Each accepted request appends a new `PriceObservation`; existing observations are not overwritten.

## Operational limitations

The shared ingestion key is a simple first-stage service credential, not a full provider identity system. Before production use, add per-provider credentials, key rotation, request rate limits, idempotency keys, audit records, and provider-specific authorization. Validate the origin and contractual permission of every feed before ingesting it. A successful API response means the submitted observation was stored; it does not independently prove that the retailer's price was accurate.
