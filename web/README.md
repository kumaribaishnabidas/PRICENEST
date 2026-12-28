# PRICENEST Web Client

A Next.js web client for the existing NestJS API.

## Run locally

1. Start PostgreSQL and Redis with the repository Docker Compose file.
2. Configure the backend environment, apply the repository migrations, and start the API.
3. Copy `.env.example` to `.env.local` in this directory.
4. Ensure the backend `CORS_ORIGINS` includes `http://localhost:3000`.
5. From this directory, run:

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Current functionality

- Sign in and account registration through the backend.
- CLAUSELY: load the authenticated organization's contract list and create contract records.
- PRICENEST: search the active product catalogue and display current verified retailer offers.

These screens use the real API; they do not create sample records or fabricate offer prices.

## Authentication note

This initial development client stores access and refresh tokens in browser session storage. That is not the recommended final production session architecture. Before production, move refresh-token handling to secure HttpOnly, SameSite cookies through a backend-for-frontend and add an appropriate CSRF strategy. Access tokens should not be persisted in local storage.

## Production launch notes

- Set `NEXT_PUBLIC_SITE_URL` to the final HTTPS origin at build time. Canonical metadata and the sitemap are intentionally omitted until this is configured.
- Review and replace every bracketed legal placeholder in `/privacy` and `/terms` before publication. The pages are drafts, not legal advice.
- The client currently uses browser session storage for bearer tokens. Replace this development approach with secure HttpOnly, SameSite cookies and a CSRF strategy before production.
- The Next.js app sends baseline security headers and a restrictive Content Security Policy. Confirm the configured API origin is the only required external connection before deployment.
- No analytics or advertising trackers are currently installed. Add consent management before enabling non-essential tracking.
- API rate limiting currently uses in-memory counters; configure a shared Redis store before running multiple API instances.
