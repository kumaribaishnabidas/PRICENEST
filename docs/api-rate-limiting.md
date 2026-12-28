# API rate limiting

The API now uses `@nestjs/throttler` with a process-local default limit of 100 requests per IP per 60-second window.

Additional route limits:

- Registration: 3 requests per IP per 60 seconds.
- Login: 5 requests per IP per 60 seconds.
- Refresh: 10 requests per IP per 60 seconds.
- CLAUSELY PDF upload: 5 requests per IP per 60 seconds.
- PRICENEST price ingestion: 30 requests per IP per 60 seconds.

## Operational limitations

The default storage is in process memory. It is appropriate only as a basic single-instance control. It does not coordinate counters between replicas, and counters reset when the process restarts. Before horizontal scaling, configure a supported shared Redis storage backend and verify proxy/IP handling so clients cannot spoof their rate-limit identity.

Tune limits against real traffic and operational needs. A rate limit is not a substitute for abuse monitoring, request-size limits, authentication, authorization or provider spend controls.
