# PRICENEST — AI-Assisted Engineering Maintenance
Run after each meaningful feature and before release. Inspect the complete diff and surrounding modules.
## Reusable cleanup and security prompt
You are reviewing PRICENEST as a senior engineer. Find dead code, duplicate logic, unused components, stale comments, unused dependencies, redundant abstractions, and unnecessary complexity introduced by this change.
Trace shopper routes through controllers, guards, Prisma queries, workers, and tests. Verify each user-owned record is scoped to the authenticated user. Check exact-variant matching, currency grouping, freshness, shipping totals, listing verification, source attribution, ingestion credentials, key rotation, idempotency, audit records, webhook validation, retry safety, and operator authorization.
Look for secrets, exposed files, unsafe debug output, missing security headers, permissive CORS, and missing rate limits. Add tests for invalid payloads, unauthorized and cross-user access, duplicate events, concurrency, worker retries, and stale data.
Prefer the smallest safe change. Do not refactor unrelated modules or replace the approved stack. Never weaken listing verification or automatically merge uncertain product matches.
Run Prisma validation/generation, build, and full Jest suite. Report exact commands and results; do not claim success unless run. Summarize findings by severity and changed files. If no safe cleanup is warranted, say so.
Do not bypass retailer access controls or provider terms. Never fabricate prices, stock, discounts, ratings, or delivery fees.