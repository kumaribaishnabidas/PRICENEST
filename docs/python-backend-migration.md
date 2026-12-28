# Python backend migration

## Target runtime

Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2, Alembic, PostgreSQL 16, Redis, JWT and Argon2. Web and mobile clients remain Next.js 15 / React 19 / TypeScript and React Native / Expo SDK 51.

## Implemented FastAPI surface

- GET /api/v1/health
- POST /api/v1/auth/register, /login, /refresh, /logout
- GET /api/v1/products: active product search with verified retailer listings and latest observations.
- GET /api/v1/products/variants/{variant_id}/compare: exact-variant offers, grouped by currency and sorted by delivered total.
- GET /api/v1/products/listings/{listing_id}/history: verified active listing history, newest-first, limit 1–100 (default 30).
- GET /api/v1/products/{product_id}: active product detail, variants, verified active retailer listings, and up to 20 newest observations per listing.
- POST /api/v1/integrations/price-observations/{listing_id}: retailer-key authenticated, verified-listing price ingestion with currency/time validation, append-only observations, idempotency, and ACCEPTED/DUPLICATE audit records. Supports current and previous retailer-scoped keys; legacy shared key is disabled unless explicitly enabled.

Money values are serialized as decimal strings. Retailer listings are filtered to verified listings from active retailers; product detail and history also require an active product. Price comparison does not mix currencies. The public NestJS service remains active while the Python port is validated.

## Migration safeguards

Wishlists, alert evaluation and notification delivery, moderation, and matching remain on NestJS. Price ingestion is implemented in FastAPI, but alert-trigger side effects are not yet ported; ingestion responses therefore report zero queued alerts until that workflow is migrated. Do not switch clients or remove NestJS until route parity and PostgreSQL integration tests pass. No production migration or deployment is performed.
