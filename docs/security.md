# TerraPulse Backend Security Architecture

This document summarizes the security controls implemented in the TerraPulse Flask backend and the controls that must be configured during deployment.

## 1. Implemented Protections (Application Layer)

1. **Input Validation & Sanitization (`backend/services/security.py`)**
   - `validate_coordinates(lat, lon)` rejects missing, non-numeric, `NaN`, `Infinity`, and out-of-range coordinates (`lat` outside `[-90, 90]`, `lon` outside `[-180, 180]`).
   - `sanitize_text(value, max_length)` strips ASCII control/null characters and enforces length bounds.
   - `validate_enum(value, allowed)` normalizes and enforces allowed schema values (`report_type`, `severity`, `verification_status`, `risk_level`).
   - `validate_http_url(value)` permits only `http://` or `https://` URLs with valid network locations.
   - `MAX_CONTENT_LENGTH` caps request bodies at 1 MB (`413` on overflow).
2. **SQLite Initialization, Backend-Only DB Access & Parameterized Query Requirement (`backend/database/db.py`)**
   - Currently implemented database operations are limited to connection configuration and non-destructive schema/index initialization (`schema.sql`); data-query routes for `locations`, `community_reports`, `risk_assessments`, and `alerts` are **not implemented yet**.
   - **Requirement for upcoming routes**: All future database-backed application routes must use parameterized SQLite queries (`?` placeholders) rather than string interpolation (this is a mandatory rule for upcoming implementation, not a claim that those routes already exist).
   - `terrapulse.db` lives inside `backend/database/` and is never exposed via Flask static routes.
   - `PRAGMA foreign_keys = ON`, `PRAGMA busy_timeout = 10000`, `timeout=10.0`, and `WAL` mode (on initialization) protect relational integrity and concurrency.
3. **Environment-Driven Secrets & CORS (`backend/services/security.py`, `backend/app.py`)**
   - Secrets (`TERRAPULSE_SECRET_KEY`, `TERRAPULSE_REPORT_TOKEN`, `TERRAPULSE_ADMIN_TOKEN`) and `CORS_ORIGINS` are loaded via environment variables (`python-dotenv` + `os.environ`) with no hardcoded credentials.
   - See `backend/.env.example` for required environment variable names.
   - In development (`APP_ENV=development`), CORS defaults to local Vite origins (`http://localhost:5173`, `http://127.0.0.1:5173`). In production (`APP_ENV=production`), wildcard `*` origins are stripped and only explicitly configured `CORS_ORIGINS` are permitted.
   - CORS is used solely for browser origin policy and is **never** treated as authentication.
4. **Rate Limiting (`SlidingWindowRateLimiter` & `@rate_limit`)**
   - Thread-safe sliding-window rate limiting is active on public endpoints (`/`, `/api/health`, `/api/weather`) with configurable `RATE_LIMIT_PUBLIC_MAX` / `RATE_LIMIT_PUBLIC_WINDOW_SECONDS`.
   - A stricter `write` scope (`RATE_LIMIT_WRITE_MAX` / `RATE_LIMIT_WRITE_WINDOW_SECONDS`) is provided for report submission and write endpoints.
   - Exceeded limits return `429 Too Many Requests` with `Retry-After` and `X-RateLimit-*` headers.
   - **Client identity**: the limiter keys on `request.remote_addr`. Client-supplied `X-Forwarded-For` / `X-Real-IP` headers are **ignored by default**, because anonymous callers can rotate them to evade per-client limits. Setting `TRUST_PROXY_HEADERS=true` makes the limiter use the **last** `X-Forwarded-For` entry (the address appended by the trusted proxy); earlier entries remain untrusted.
   - `GET /api/reports` pagination defaults to 50 rows and caps at 200 rows (`limit` above 200 is clamped to 200); zero, negative, non-integer or boolean limits return `400`.
5. **Authentication & Authorization (`@require_auth`)**
   - `@require_auth(roles=...)` validates `Authorization: Bearer <token>` or `X-API-Key: <token>` using constant-time `hmac.compare_digest` against server-configured tokens (`reporter` and `admin` roles).
   - Missing or invalid credentials return `401`; valid credentials lacking the required role return `403`.
   - Public read-only climate endpoints (`/api/weather`, and planned `GET /api/risk/*`, `GET /api/locations`, `GET /api/reports`, `GET /api/alerts`) remain accessible without authentication.
   - **Browser & Client Credential Rule**: Report submission from browser clients in upcoming phases must use a secure user-authentication flow (such as HttpOnly session cookies) or short-lived backend-issued credentials—never shared reporter secrets in `VITE_*` variables or browser JavaScript. Administrative tokens (`TERRAPULSE_ADMIN_TOKEN`) must remain strictly server-side.
6. **Safe Error Handling & Security Headers (`backend/app.py`, `backend/services/weather_service.py`)**
   - Global JSON error handlers (`400`, `404`, `405`, `413`, `429`, `500`) prevent stack traces, SQLite paths, or internal exceptions from appearing in API responses.
   - Upstream weather failures are logged server-side while returning generic error messages to callers.
   - Responses include `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Strict-Transport-Security` over HTTPS / production.
   - Flask debug mode is disabled when `APP_ENV=production`.

---

## 2. Deployment Configuration Requirements (Not Completed Local Features)

> **Important**: The items below are **deployment requirements**, **not** completed local development features. Local development uses Flask's built-in development server over HTTP, single-process in-memory rate limiting, and standard local OS file permissions.

The following protections cannot be enforced by Flask source code alone and **must** be configured in the deployment environment:

1. **HTTPS / TLS Termination**: Not active in local `app.run` development; production must deploy behind a TLS-terminating reverse proxy (e.g., Nginx, Caddy, cloud load balancer) redirecting HTTP to HTTPS and forwarding `X-Forwarded-Proto: https` and `X-Forwarded-For`.
   - If (and only if) every request reaches the app through that trusted proxy and the app is not directly reachable, set `TRUST_PROXY_HEADERS=true` so rate limiting can use `X-Forwarded-For`. The proxy must overwrite/sanitize the header; do not enable this when clients can reach the app directly.
2. **Production WSGI Server**: Not active in local development; production must run via a WSGI server such as Gunicorn or Waitress rather than Flask's built-in development server (`app.run`).
3. **Secret & User-Auth Management**: Inject strong random values for `TERRAPULSE_SECRET_KEY`, `TERRAPULSE_REPORT_TOKEN`, and `TERRAPULSE_ADMIN_TOKEN` via environment/secret manager; never commit `.env` files, keep administrative tokens strictly server-side, and use a secure user-authentication flow or short-lived backend-issued credentials for browser report submissions (never `VITE_*` secrets).
4. **Strict Origin Configuration**: Set `APP_ENV=production` and `CORS_ORIGINS=https://<your-frontend-domain>`.
5. **Database File Permissions & Isolation**: Not enforced by Flask in local development; production must restrict OS file permissions on `backend/database/terrapulse.db` (`-wal`/`-shm`) to the backend service user only and ensure `backend/` is never exposed via a web server's static document root.
6. **Multi-Worker Rate Limiting**: Not implemented in local single-process development (`SlidingWindowRateLimiter` is per-process in-memory); multi-worker production deployments must enforce rate limits at the reverse proxy/API gateway or swap in a shared store (e.g., Redis).
