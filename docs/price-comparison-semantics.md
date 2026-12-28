# Product price comparison

`GET /api/v1/products/variants/:variantId/compare` returns the latest known observation for each active, verified retailer listing of the exact product variant. Pending and rejected listings are excluded from public product details, price history, and comparison.

Offers are grouped by currency. Amounts in different currencies are never ranked together.

## Delivered-price ordering

Each offer includes:

- `amount`: observed item price.
- `shippingAmount`: shipping charge when supplied by the source.
- `totalAmount`: item price plus known shipping charge.
- `observedAt` and `collectedAt`: source observation time and platform collection time.
- `ageMinutes`: elapsed minutes since observation, or `null` if the observation timestamp is in the future.
- `isFresh`: true only when the observation is not in the future and is no more than 24 hours old.

Offers inside each currency group are sorted by `totalAmount`, not just the item price. If shipping is unknown, the known item price is used as the total and the response keeps `shippingAmount` null. Consumers should label this as a known subtotal rather than a guaranteed delivered price.

Future-dated observations are treated as not fresh. The ingestion endpoint separately validates incoming observation timestamps.
