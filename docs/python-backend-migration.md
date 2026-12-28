# Python backend migration

## Target runtime

Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2, Alembic, PostgreSQL 16, Redis, JWT and Argon2. Web and mobile clients remain Next.js 15 / React 19 / TypeScript and React Native / Expo SDK 51.

## Implemented FastAPI surface

- GET /api/v1/health
- POST /api/v1/auth/register, /login, /refresh, /logout
- GET /api/v1/wishlists: authenticated user's wishlists and saved variant IDs.
- POST /api/v1/wishlists: create a named wishlist for the authenticated user.
- POST /api/v1/wishlists/{wishlist_id}/items: add an active product variant; duplicate additions are idempotent.
- DELETE /api/v1/wishlists/{wishlist_id}/items/{variant_id}: remove a saved variant. All wishlist operations enforce ownership.
- GET /api/v1/products: active product search with verified retailer listings and latest observations.
- GET /api/v1/products/variants/{variant_id}/compare: exact-variant offers, grouped by currency and sorted by delivered total.
- GET /api/v1/products/listings/{listing_id}/history: verified active listing history, newest-first, limit 1–100 (default 30).
- GET /api/v1/products/{product_id}: active product detail, variants, verified active retailer listings, and up to 20 newest observations per listing.
- POST /api/v1/integrations/price-observations/{listing_id}: retailer-key authenticated, verified-listing price ingestion with currency/time validation, append-only observations, idempotency, and ACCEPTED/DUPLICATE audit records. Supports current and previous retailer-scoped keys; legacy shared key is disabled unless explicitly enabled.

After a newly accepted observation, matching ACTIVE alerts for the exact product variant and currency are triggered when the observation amount plus known shipping is at or below the target. Alert state changes and durable notification outbox records are committed with the observation. Duplicate observations do not trigger alerts again. Money values are serialized as decimal strings. Retailer listings are filtered to verified listings from active retailers; product detail and history also require an active product. Price comparison does not mix currencies. The public NestJS service remains active while the Python port is validated.

## PostgreSQL integration testing

The PostgreSQL suite also exercises the FastAPI ingestion HTTP endpoint with a retailer-scoped key. It verifies that an accepted observation triggers a matching alert and queues exactly one durable notification, while replaying the same external observation ID is idempotent and does not create a second alert or notification.


PostgreSQL integration coverage now runs in CI against an isolated PostgreSQL 16 service database. The integration test creates the mapped schema, writes a product, variant, retailer listing, price observation, alert, notification, and ingestion audit, then verifies persisted price and outbox records. This validates the mapped metadata and basic relational round-trip in a clean database; it is not yet a comparison against a restored production database or a proof that all legacy migrations are compatible.

## Migration safeguards

Moderation and product matching remain on NestJS. Wishlist create/list/add/remove operations now have FastAPI parity for the documented routes; clients remain on NestJS until the complete migration is validated. Alert evaluation and durable notification outbox creation are implemented in the FastAPI ingestion transaction. A standalone Python worker (`python -m app.notification_worker`) now claims outbox records with PostgreSQL row locks and SKIP LOCKED semantics, sends an authenticated idempotent webhook, recovers stale leases, and retries failures with bounded exponential backoff (maximum five attempts). It requires NOTIFICATION_WEBHOOK_URL and NOTIFICATION_WEBHOOK_TOKEN; non-local webhook URLs must use HTTPS. Do not switch clients or remove NestJS until route parity and PostgreSQL integration tests pass. No production migration or deployment is performed.
