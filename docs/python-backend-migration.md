# Python backend migration

## Target runtime

The target backend is Python 3.12 with FastAPI, Pydantic v2, SQLAlchemy 2, Alembic, PostgreSQL 16, Redis, JWT and Argon2. The web and mobile clients remain Next.js 15 / React 19 / TypeScript and React Native / Expo SDK 51.

## Migration status

The FastAPI service is an incremental implementation alongside the existing NestJS service. NestJS remains the active feature-complete API and must not be removed until equivalent behavior, database integration tests, and deployment checks are complete.

## Implemented FastAPI surface

- GET /api/v1/health
- POST /api/v1/auth/register
- POST /api/v1/auth/login
- POST /api/v1/auth/refresh
- POST /api/v1/auth/logout
- GET /api/v1/products with active-product search, category filtering, verified retailer listings, and latest observation per listing.
- GET /api/v1/products/variants/{variant_id}/compare returns the exact variant, verified active-retailer offers, latest observations, currency-separated offer groups, delivered totals when shipping is known, observation age, and the 24-hour freshness flag.

Price amounts remain decimal strings in JSON to avoid binary floating-point precision loss. Offers are sorted by delivered total only within their own currency group. If shipping is unknown, the displayed total equals the item price, matching the existing service behavior. The comparison endpoint is public, matching the existing client API.

The Python models map existing User, RefreshSession, Product, ProductVariant, Retailer, RetailerListing, and PriceObservation tables. Price history, ingestion, moderation, product matching, wishlists, price alerts, alert evaluation, and notification delivery still run through NestJS.

## Migration sequence

1. Establish the Python service, configuration, health checks, linting, and tests.
2. Port SQLAlchemy models and Alembic migrations; verify schema compatibility against PostgreSQL.
3. Port product detail, price history, retailer ingestion, moderation, matching, wishlists, alerts, and notification worker behavior.
4. Run API contract and integration tests against PostgreSQL and Redis.
5. Point web and mobile clients to FastAPI only after feature parity and end-to-end verification.
6. Remove NestJS/Prisma only after parity and deployment verification.

## Data safety

No production database migration or deployment is performed by this repository scaffold. Do not run destructive schema changes during migration. Existing data must be backed up and validated against a reversible migration plan.
