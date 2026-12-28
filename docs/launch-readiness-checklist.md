# PRICENEST — Launch readiness and UX implementation tracker

This is an evidence-based checklist, not a claim of launch readiness. A checked item must have an implementation and verification record. A blank item remains work.

## Product and UX

- [x] Clear primary action: search products and save a variant to a wishlist.
- [x] Real product workflow: catalogue search, verified retailer listings and wishlist API.
- [x] Responsive layout baseline.
- [x] Offer totals include known shipping; unknown shipping is not invented.
- [x] Loading/error/empty state handling is being added to catalogue search.
- [ ] Dedicated exact-variant comparison page and currency-separated comparison.
- [ ] Price-history chart based on real observation timestamps.
- [ ] Price-alert creation, pause/resume/archive and notification status screens.
- [ ] Retailer operations and product/listing moderation interface.
- [ ] Reusable data table with filtering, sorting, pagination and bulk actions.
- [x] Command palette (Ctrl/Cmd+K) and keyboard shortcuts.
- [ ] Autosave only for future editable preferences/notes where appropriate.
- [ ] Onboarding and wishlist setup completion.
- [ ] Verify forms, keyboard navigation, contrast and screen-reader announcements.
- [ ] Test every internal and external link on the deployed domain.

## Launch and discoverability

- [x] Page-specific metadata title and description.
- [x] Custom 404 page.
- [x] robots.txt and sitemap.xml generation.
- [x] Privacy notice and terms pages exist as clearly marked legal drafts.
- [x] FAQ page.
- [x] Favicon and social sharing metadata.
- [ ] Replace legal placeholders and obtain jurisdiction-specific legal review.
- [ ] Set production canonical origin and verify canonical URLs.
- [ ] Add analytics only after provider selection and privacy/consent review.
- [ ] Add cookie consent before any non-essential cookie or tracking technology is enabled. Current web client does not use analytics or advertising cookies.
- [ ] Verify retailer data sources, feed permissions, refresh cadence and attribution.
- [ ] Configure verified support/privacy/security contact details.
- [ ] Production accessibility, broken-link and performance audits.

## Security — current implementation evidence

- [x] .env files are ignored by Git; only blank example templates are committed.
- [x] JWT access and refresh authentication and persisted refresh-session revocation.
- [x] Named operator identity and admin-only operator management/audit access.
- [x] Retailer-scoped high-entropy credentials and key rotation overlap.
- [x] Idempotent ingestion and audit outcomes.
- [x] Input DTO validation rejects unknown fields.
- [x] Exact CORS origin allowlist and baseline security headers.
- [x] Gitleaks CI scans repository content and commit history.
- [ ] Rate limiting for authentication, registration, ingestion and operations.
- [ ] Production HttpOnly/Secure/SameSite cookie-based session architecture and CSRF strategy.
- [ ] Production HTTPS, TLS termination and trusted-proxy verification.
- [ ] Verify ownership tests for all wishlist, alert and notification operations.
- [ ] Production secret manager, key rotation and webhook spend/egress controls.
- [ ] Production deployment configuration, debug-mode review and backup restore test.

## UX patterns

| Pattern | Current status |
|---|---|
| Optimistic updates | Not yet; mutations wait for server confirmation |
| Skeleton loaders | Implemented for catalogue loading |
| Command palette | Implemented with Ctrl/Cmd+K quick actions |
| Persistent sidebar | Desktop sidebar and compact mobile navigation are implemented; device-level verification remains open |
| Loading, empty and error states | Implemented for catalogue search and empty results |
| Autosave | Not currently applicable |
| Debouncing / throttling | 350 ms debounced product search and API throttling implemented |
| Smart validation | Native constraints and API DTO validation |
| Bulk actions | Not yet |
| Reusable data table | Not yet |
| Advanced filters | Not yet; backend supports category filtering but the UI filter is still open |
| Keyboard shortcuts | Ctrl/Cmd+K, Escape and / to focus search implemented |
| Tier indicators | Not applicable; no paid tiers |
| Onboarding capture | Basic registration and initial wishlist |
| Referral pages | Not applicable until a referral programme exists |
| Custom 404 | Added |
| Mobile layouts | Baseline responsive CSS; verify on devices |
| Destructive action protection | Archive confirmation UI still needed |
| Graceful error recovery | Catalogue retry implemented; token refresh/session-expiry flow remains open |

## Render deployment naming plan

The Render project will be named **PRICENEST**. Planned service names are:

- `pricenest-web` — Next.js frontend.
- `pricenest-api` — current NestJS API and notification worker runtime, until feature parity is verified.
- `pricenest-fastapi` — incremental FastAPI service; do not route production traffic to it until parity and schema compatibility are verified.
- `pricenest-postgres` and `pricenest-redis` — managed data services, with production backup and access controls configured.

Deployment remains gated on closing the release checklist, confirming authorized retailer data sources, validating environment variables and database migrations against a production-like database, and completing a staging smoke test. No Render service has been created yet.

## Release gate

Do not call this production-ready until the unchecked security, legal, accessibility, deployment and operational items are closed with evidence.
