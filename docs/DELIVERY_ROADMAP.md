# Delivery roadmap

## Sprint 0 — Repository foundation
- [x] Establish repository documentation and project conventions
- [x] Add NestJS API starter and health endpoint
- [x] Add PostgreSQL and Redis local services
- [x] Add initial Prisma catalog and pricing schema
- [ ] Add package lockfile and verify clean installation
- [ ] Add automated build and test checks

## Sprint 1 — Identity and user preferences
- Authentication with refresh-token rotation
- User profile, locale, currency, and notification preferences
- Authorization and account-security tests

## Sprint 2 — Product catalog
- Canonical products, variants, categories, and retailer records
- Product search and filtering
- Product identity rules based on GTIN/EAN/UPC, MPN, model, and variant attributes

## Sprint 3 — Price collection
- Provider adapter interface and first approved data source
- Store append-only price observations with currency, source, availability, and timestamps
- Clearly label demo fixtures; never present them as live offers

## Sprint 4 — Comparison and history
- Compare only equivalent variants
- Price history and freshness indicators
- Shipping and other cost components where the source provides them

## Sprint 5 — Wishlists and alerts
- Saved products and target-price alerts
- Background evaluation with BullMQ
- Notification delivery with retry and deduplication

## Sprint 6 — Recommendations and clients
- Explainable recommendations based on user-selected criteria
- Next.js web application and Expo mobile application
- Analytics, security review, observability, backups, and deployment

## Acceptance principles
- Every offer identifies its source and observation time.
- Different variants are not silently treated as equivalent.
- Price observations are append-only.
- No unverified price or availability is described as current.