# PRICENEST — Product, Technical and UX Specification
## Product requirements
PRICENEST helps shoppers find equivalent product variants, compare retailer offers, inspect price history, save products, and configure price alerts using source-attributed observations.
### Goals
- Compare exact variants; model, size, storage, colour, and pack quantity can materially matter.
- Display source, currency, freshness, availability, and delivery-charge caveats.
- Exclude unverified listings from public offers.
- Make alerts dependable through durable, retry-safe delivery.
- Make operator review attributable.
- Never fabricate live prices, discounts, stock, ratings, or shipping fees.
### Core journeys
Search → product detail → choose exact variant → compare verified offers → inspect currency, total-price semantics, and freshness → inspect history → wishlist/alert → notification status. Operator journey: pending products/listings → inspect evidence → review → inspect retailer health and audit history.
### Non-functional requirements
Variant correctness, ingestion idempotency, source timestamps, bounded APIs, scoped user ownership, retry-safe notifications, operator-only controls, and permitted retailer data access.
## Technical requirements
Approved stack: Next.js + TypeScript web client (planned); React Native + Expo mobile client (planned); NestJS modular-monolith API; PostgreSQL + Prisma; separate worker; Redis + BullMQ is intended, while the current notification worker uses a PostgreSQL durable outbox; REST /api/v1; Jest now, Supertest and Playwright as coverage expands; Docker Compose and GitHub Actions. Retailer sources must be approved APIs, affiliate feeds, or permitted providers.
Do not add Supabase, Firebase, Clerk, Stripe, or another database merely because a reference graphic lists them. Payment integration is out of scope until paid plans are approved.
Current backend includes auth, product/variant APIs, retailer ingestion, idempotency, history/compare, wishlists, alerts, notification outbox, moderation, matching, retailer health, operator identity, and review audit. Web and mobile clients remain planned.
## App flow
Discovery/search → product detail → exact variant → verified comparison → price history → wishlist or alert → notification status.
## UI/UX design brief
Use a clean commerce utility interface with readable price typography, neutral surfaces, restrained accent, 4px spacing base, accessible focus, WCAG 2.2 AA contrast, and reduced motion. Avoid promotional styling unsupported by evidence.
Navigation: Discover, Categories, Wishlists, Price Alerts; product tabs: Overview, Compare Offers, Price History; operator navigation is visible only to authorized operators.
States: skeletons; no verified offers; stale observation timestamp; unknown shipping shown separately; currency grouping without silent conversion; alert queued/processing/sent/failed; errors explain whether changes saved and offer safe retry.
### SaaS UX patterns
1. Optimistic UI only for reversible wishlist toggles; confirm server persistence for alerts.
2. Skeleton loaders for discovery, detail, comparison, and history.
3. Command palette for navigation and recent products, optional for shoppers.
4. Persistent desktop navigation with accessible mobile collapse.
5. Complete loading, empty, error, and success states.
6. Autosave only for low-risk preferences with save status.
7. Debounced product search.
8. Throttle repeated refreshes; server controls remain authoritative.
9. Smart validation for target price, currency, and variant.
10. Bulk wishlist actions only with preview.
11. Reusable tables for operator queues and audit history.
12. Filters for category, brand, retailer, currency, freshness, and availability when supported.
13. Accessible keyboard shortcuts.
14. Defer tier indicators until subscriptions exist.
15. Collect minimal onboarding preferences and allow skip.
16. Referral pages only after an approved program; disclose affiliate relationships.
17. Helpful custom 404.
18. Mobile comparison cards and responsive history.
19. Confirm destructive alert archival and bulk removal.
20. Graceful recovery using idempotent retries where supported.
### Trust presentation
Show retailer, observation time, currency, verification, and freshness. Show shipping only when known. Group currencies. Never show a lowest-price badge when variants or freshness are incomparable.
## Data model
The current Prisma schema is authoritative. Core entities include User, Retailer, Product, ProductVariant, RetailerListing, PriceObservation, Wishlist, WishlistItem, PriceAlert, AlertNotification, PriceIngestionAudit, OperationsOperator, and OperationsReviewAudit. Preserve unique GTIN and ingestion idempotency constraints.
## Delivery plan
1. Foundation: auth, catalog, variants.
2. Price data: retailer ingestion, verification, history.
3. Shopper workflows: compare, wishlist, alerts.
4. Delivery: durable notification outbox and worker.
5. Operations: moderation, matching, retailer health, operator administration.
6. Web client: discovery, product detail, compare, alerts; Playwright critical paths.
7. Mobile client: discovery, compare, saved products; accessibility tests.
8. Production readiness: monitoring, data-provider agreements, privacy, backups, restore tests.
## Data boundary
Use retailer-approved APIs, affiliate feeds, and permitted providers. Do not bypass access controls or provider restrictions. Never present seeded, stale, estimated, or unverified data as live verified offers.