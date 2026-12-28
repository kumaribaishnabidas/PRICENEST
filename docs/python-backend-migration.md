# Python backend migration

## Target runtime

The target backend is Python 3.12 with FastAPI, Pydantic v2, SQLAlchemy 2, Alembic, PostgreSQL 16, Redis, JWT and Argon2. The web and mobile clients remain Next.js 15 / React 19 / TypeScript and React Native / Expo SDK 51.

## Migration status

The FastAPI service currently provides the application entry point, versioned health endpoint, typed settings, async SQLAlchemy engine/session factory, and an isolated Pytest/ruff CI workflow.

The existing NestJS service remains the active feature-complete API during migration. It must not be removed or silently replaced until the FastAPI implementation has equivalent tested behavior for authentication and refresh-session revocation, product and variant catalogue, retailer listings and price ingestion, price history and comparison, product moderation and matching, wishlists, price alerts, alert evaluation, notification outbox, and delivery worker operations.

## Migration sequence

1. Establish Python service, configuration, health checks, linting, and tests.
2. Port SQLAlchemy models and Alembic migrations; verify schema compatibility against PostgreSQL.
3. Port authentication, JWT rotation, Argon2 password hashing, and authorization.
4. Port product, variant, retailer, listing, ingestion, history, comparison, moderation, and matching APIs.
5. Port wishlists, alerts, transactional outbox, and notification worker with retry and idempotency guarantees.
6. Run API contract tests and integration tests against PostgreSQL and Redis.
7. Point the web client to the FastAPI API and verify end-to-end workflows.
8. Only after parity and deployment verification, remove the NestJS/Prisma implementation.

## Data safety

Do not run destructive schema changes during the code migration. Existing production data, if any, must be backed up and tested against a reversible migration plan. No production database migration or deployment is performed by this repository scaffold.
