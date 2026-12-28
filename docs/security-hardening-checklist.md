# PRICENEST — Security Hardening Checklist
This checklist is not a certification. Mark items complete only with code and test/operational evidence.
## Identity and authorization
- [x] Passwords are hashed and refresh sessions are persisted/revocable.
- [x] Named operator identity and active-state checks exist.
- [x] Sensitive operator audit history requires a named ADMIN.
- [x] Machine integration key is separate from named operator credentials.
- [x] Add global in-memory API rate limiting plus stricter registration, login, refresh and price-ingestion limits. Multi-instance shared-store limiting remains open.
- [ ] Add automated ownership tests for every wishlist, alert, and notification route.
- [ ] Review JWT issuer, audience, expiry, rotation, and secret management.
## Input and integration security
- [x] Global DTO validation rejects unknown fields.
- [x] Retailer credentials are high-entropy and compared timing-safely.
- [x] Retailer-scoped current/previous keys support rotation.
- [x] Listing verification gates public offers and ingestion.
- [x] Ingestion idempotency and audit outcomes are recorded.
- [ ] Add strict payload limits and ingestion rate limits.
- [ ] Validate external payloads against provider-specific schemas.
- [ ] Store provider credentials in a production secret manager.
- [x] Gitleaks CI scans repository content/history; keep production provider credentials in a secret manager.
## API and browser controls
- [x] API adds baseline security headers including nosniff, frame denial, referrer policy, permissions policy, and a restrictive API content policy.
- [x] Next.js web client adds CSP, nosniff, frame denial, referrer policy, permissions policy and production-only HSTS; validate the policy against the final deployment origin.
- [x] CORS uses an exact comma-separated origin allowlist from CORS_ORIGINS; wildcard credentials are not enabled.
- [ ] Replace in-memory throttling with a shared Redis-backed store before multi-instance deployment.
- [ ] Disable debug mode and return generic internal errors in production.
- [ ] Protect or disable interactive API docs in production as appropriate.
- [ ] Verify TLS and trusted proxy configuration.
## Data and privacy
- [ ] Verify user ownership in every wishlist, alert, and notification query and mutation.
- [ ] Define data export, deletion, and retention behavior.
- [ ] Restrict operational audit data to named administrators.
- [ ] Avoid logging credentials, secrets, personal data, and full provider payloads.
- [ ] Encrypt backups and test restoration; use least-privilege DB/integration identities.
- [ ] Document source, permitted use, refresh cadence, and attribution for each retailer feed.
## Worker and notifications
- [x] Durable outbox records delivery state and retry attempts.
- [x] Worker uses leases, bounded attempts, and backoff.
- [x] Webhook destination requires HTTPS except local development.
- [ ] Add queue-age, retry-exhaustion, and delivery-latency metrics.
- [ ] Add production egress allowlisting and block private/internal webhook destinations.
- [ ] Rotate webhook credentials and redact persisted errors.
- [ ] Test duplicate events and worker crash recovery under concurrency.
Record commit, test, environment, and reviewer for each completed item. A passing build is not a security review.