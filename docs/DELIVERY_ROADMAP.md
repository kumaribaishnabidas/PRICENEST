# Delivery roadmap

This roadmap reflects the implementation currently present in the repository. A completed item means code and automated verification exist; it does not imply live retailer coverage or a production deployment.

## Foundation and delivery

- [x] Public repository, architecture notes, engineering standards, and environment templates
- [x] NestJS modular-monolith API with PostgreSQL/Prisma and Redis local services
- [x] FastAPI migration service using Python 3.12, Pydantic v2, SQLAlchemy 2, and Alembic
- [x] Docker-based local dependencies and GitHub Actions for backend, FastAPI/PostgreSQL integration, and secret scanning
- [x] Next.js web client, responsive catalogue/account pages, metadata, FAQ, and legal-draft pages
- [ ] Add and verify lockfiles for every independently installable application
- [ ] Complete clean-clone build and end-to-end verification on a supported local environment

## Identity and catalogue

- [x] Registration, login, access/refresh tokens, refresh rotation, and persisted refresh-session revocation
- [x] Canonical products, product variants, retailers, retailer listings, and GTIN validation in NestJS
- [x] Public catalogue search, product detail, and verified-listing filters
- [x] Python catalogue, product detail, exact-variant comparison, and listing-history endpoints
- [ ] Expand ownership and authorization tests for all wishlist, alert, and account operations
- [ ] Move browser authentication to Secure, HttpOnly, SameSite cookies with a documented CSRF strategy before production

## Price collection and comparison

- [x] Append-only price observations with source, currency, timestamp, availability, and freshness metadata
- [x] Retailer-scoped high-entropy ingestion keys, previous-key overlap, timing-safe comparison, and optional legacy-key gate
- [x] Idempotent ingestion and audit outcomes
- [x] Exact-variant comparison, currency separation, latest observation per listing, known shipping totals, and freshness flags
- [x] Price-history endpoint and web trend summaries
- [x] Product and listing moderation, retailer health, matching candidates, and operator audit in NestJS
- [ ] Add the first approved live retailer/affiliate feed and document its permission, attribution, and refresh terms
- [ ] Port moderation and product matching operations to FastAPI and verify parity before retiring NestJS

## Wishlists, alerts, and notifications

- [x] Wishlist and price-alert APIs in NestJS
- [x] Account workspace with wishlist, alert controls, and notification delivery status
- [x] Python alert evaluation after accepted ingestion, transactional durable outbox creation, and duplicate protection
- [x] Python notification worker with PostgreSQL SKIP LOCKED claiming, lease recovery, idempotent webhook delivery, and bounded retries
- [ ] Port wishlist and full alert-management routes to FastAPI
- [ ] Add production notification provider integration and verify delivery, bounce/failure handling, and user preferences

## Web and mobile clients

- [x] Next.js catalogue search, product detail, exact-variant offers, price history, wishlist, and account workspace
- [x] Responsive baseline, command palette, keyboard shortcuts, and explicit loading/error/empty states
- [ ] Switch the web client to FastAPI only after parity and contract tests pass
- [ ] Add Expo React Native mobile application and verify Android/iOS builds
- [ ] Complete accessibility, browser/device, and end-to-end regression testing

## Production readiness

- [x] Baseline security headers, exact CORS allowlist, API rate limiting, retailer credential controls, and secret scanning
- [x] PostgreSQL 16 CI integration tests for mapped SQLAlchemy models, ingestion, alert triggering, and notification outbox persistence
- [ ] Validate Alembic migrations against a restored Prisma-compatible schema; do not run against production as a test
- [ ] Use Redis-backed shared rate limits and production-grade secret/key management
- [ ] Configure HTTPS, trusted proxy settings, observability, alerting, backups, and a tested restore procedure
- [ ] Verify approved price data sources, attribution, coverage, freshness, and retailer terms
- [ ] Complete legal review, privacy/support contact details, accessibility and performance audits
- [ ] Deploy web, API, worker, and database to selected providers; verify health checks and rollback
- [ ] Run a documented production smoke test before public launch

## Acceptance principles

- Offers identify their retailer/source and observation time.
- Different variants are never silently treated as equivalent.
- Price observations are append-only and duplicate ingestion is idempotent.
- Unknown shipping, stock, or price data is never invented.
- Seeded/demo data is always labelled and never presented as live retailer pricing.
