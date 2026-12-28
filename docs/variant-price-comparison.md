# Variant price comparison API

## Endpoint

`GET /api/v1/products/variants/:variantId/compare`

The endpoint compares the latest recorded price observation for each active retailer listing attached to the exact requested product variant.

## Response behavior

- Only active products and active retailers are included.
- Each listing contributes its most recent observation by `observedAt`.
- Offers are grouped by currency. Different currencies are never sorted or compared as if they were equivalent.
- Offers within each currency group are sorted by amount, lowest first.
- `isFresh` is true when the observation is no more than 24 hours old.
- Listings without observations are counted separately and are not presented as priced offers.
- The response includes the source label and observation/collection timestamps so clients can display provenance and freshness.

## Important interpretation

The lowest stored amount is not necessarily the lowest delivered cost. Shipping, taxes, promotions, seller reliability, and product condition may differ. The API returns shipping separately when available and does not estimate missing charges. A stale observation remains visible but is marked stale; clients should not present it as a verified current price.
