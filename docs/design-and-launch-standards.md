# Design, UX and Launch Standards

This document translates the supplied design and launch review lists into implementation standards for this repository. It is a quality checklist, not a statement that every item is complete.

## Visual anti-pattern review

The web client should avoid these patterns unless a real product requirement justifies them:

1. Harsh gradients — use solid, restrained surfaces.
2. Decorative Lucide iconography — prefer clear text labels and native controls.
3. Pure-white full-page backgrounds — use a considered neutral canvas with readable contrast.
4. Rainbow coloring — keep a small semantic palette.
5. Drop shadows — use borders and spacing to establish hierarchy.
6. Three feature cards in a row — do not force generic marketing layouts into product screens.
7. Emojis — use plain language and purposeful interface labels.
8. Liquid-glass effects — prioritize legibility and stable surfaces.
9. Em dashes as a repeated stylistic crutch — write direct sentences and use punctuation deliberately.
10. Default Inter, Geist or Space Grotesk branding — choose a restrained system and editorial type treatment.
11. Colored left stripes — do not use decorative status bars without meaning.
12. Fake testimonials — publish only attributable, permissioned customer statements.
13. Bento grids — use information architecture that matches actual tasks.
14. Decorative terminal windows — show real product behavior instead.
15. False contrast copy such as “it's not X, it's Y” — explain the actual capability.
16. Checkmark bullets as decoration — use meaningful status text.
17. Three generic pricing tiers — only add plans when the business model exists.
18. No real product demos — use real API-backed workflows and clearly label any demo data.
19. Excessively soft corner radii — prefer precise, consistent geometry.
20. Purple-and-black by default — use a product-specific palette.
21. No skeleton loaders — show loading state when data is pending.
22. Decorative radial orbs — omit non-functional visual effects.
23. Decorative dot grids — omit background texture without information value.
24. Sparkle icons — avoid decoration masquerading as functionality.
25. Animated arrows — use clear, static action labels.
26. Missing terms of service — publish reviewed terms before launch.
27. Missing privacy notice — publish a reviewed privacy notice before launch.
28. Hover animations — avoid motion that does not improve task feedback.
29. Neon colors — reserve color for meaningful status and focus.
30. Generic pastel palettes — use intentional, accessible colors with adequate contrast.

## Launch checklist

- [ ] Privacy notice: replace placeholders and obtain legal review.
- [ ] Terms page: replace placeholders and obtain legal review.
- [x] Clear primary CTA in the current product flow.
- [x] FAQ page.
- [x] robots.txt route.
- [x] sitemap.xml route.
- [x] Custom 404 page.
- [ ] Alternative text for every meaningful image added in future. Current screens use no content images.
- [ ] Analytics: choose a provider and document its data collection before adding it.
- [x] Metadata titles.
- [x] Meta descriptions.
- [x] Social sharing metadata and generated social image.
- [x] Favicon.
- [x] Canonical URL support, conditional on production NEXT_PUBLIC_SITE_URL.
- [ ] Cookie consent before adding non-essential cookies or trackers. Current app has no analytics or advertising trackers.
- [x] Responsive layout baseline; device-level verification remains open.
- [ ] Accessibility audit with keyboard, screen reader and contrast checks.
- [ ] Test all forms in the deployed environment.
- [ ] Check all links on the deployed domain.
- [ ] Production performance audit and optimization.

## UX patterns

| Pattern | Standard |
|---|---|
| Optimistic UI updates | Use only where rollback and conflict behavior are designed; current mutations wait for server confirmation. |
| Skeleton loaders | Use for pending API data; current list/catalogue has skeleton states. |
| Command palette | Ctrl/Cmd+K opens task shortcuts. |
| Persistent sidebar navigation | Keep navigation visible on desktop and convert it to a compact mobile navigation. |
| Loading and empty states | Distinguish loading, empty, error and populated states. |
| Autosave | Add only to editable content with clear save status and recovery. |
| Debouncing | Debounce high-frequency search input. |
| Throttling | Apply server-side request limits to sensitive endpoints. |
| Smart form validation | Combine native constraints with authoritative API validation. |
| Bulk actions | Add when list operations and selection semantics exist. |
| Reusable data table | Use a consistent table abstraction when filtering and pagination are introduced. |
| Advanced filtering | Add filters that correspond to actual backend query support. |
| Keyboard shortcuts | Document shortcuts and preserve normal input behavior. |
| Tier-based UI indicators | Do not display tiers until paid plans exist. |
| Onboarding data capture | Ask only for information needed to configure the workspace. |
| Referral and affiliate pages | Add only when an actual programme exists. |
| Custom 404 | Implemented. |
| Mobile-optimized layouts | Responsive baseline implemented; real device testing remains open. |
| Destructive action protection | Require explicit confirmation for destructive actions. |
| Graceful error recovery | Provide actionable errors and retry where safe. |

## Security standards

- Keep secrets server-side; never put private API keys in NEXT_PUBLIC variables.
- Keep environment files out of Git and scan both current files and repository history.
- Protect administrative routes and enforce authorization on the server, not only in the UI.
- Validate and normalize user input; rely on parameterized Prisma queries.
- Test XSS handling and use React's escaped rendering; never render untrusted HTML without a sanitizer.
- Verify database ownership and tenant isolation.
- Apply rate limits and request-size limits at the API and edge.
- Add explicit spend limits before enabling paid external AI or notification providers.
- Validate uploaded files, enforce size/type limits, store privately and scan for malware before production.
- Use secure session cookies and a CSRF strategy for production browser authentication.
- Keep CORS exact and narrow.
- Enforce HTTPS and secure transport configuration.
- Maintain security headers and restrictive content policies appropriate to each app.
- Use Secure, HttpOnly and SameSite cookie attributes when cookie sessions are implemented.
- Disable debug and verbose error output in production.
- Review production configuration, secret rotation, backup restoration and incident procedures.

## Evidence and release gates

A checklist item may be marked complete only when code, test output, or a verified deployment demonstrates it. A successful build alone is not evidence of accessibility, legal compliance, data privacy or production security.
