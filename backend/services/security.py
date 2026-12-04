from collections import defaultdict, deque
from functools import wraps
import hmac
import math
import os
from pathlib import Path
import re
import threading
import time
from urllib.parse import urlparse

from dotenv import load_dotenv
from flask import current_app, g, jsonify, request

BACKEND_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BACKEND_DIR / ".env")

_CONTROL_CHARS_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


def parse_cors_origins(raw_origins, app_env="development"):
    """Parse comma-separated CORS origins; avoid wildcards in production."""
    if isinstance(raw_origins, (list, tuple)):
        origins = [str(o).strip() for o in raw_origins if str(o).strip()]
    elif raw_origins:
        origins = [o.strip() for o in str(raw_origins).split(",") if o.strip()]
    elif app_env == "production":
        origins = []
    else:
        origins = ["http://localhost:5173", "http://127.0.0.1:5173"]

    if app_env == "production":
        origins = [o for o in origins if o != "*"]
    return origins


def load_security_config():
    """Load security settings from environment variables without hardcoded secrets."""
    app_env = os.environ.get("APP_ENV", os.environ.get("FLASK_ENV", "development")).strip().lower()
    return {
        "APP_ENV": app_env,
        "SECRET_KEY": os.environ.get("TERRAPULSE_SECRET_KEY"),
        "CORS_ORIGINS": parse_cors_origins(os.environ.get("CORS_ORIGINS"), app_env=app_env),
        "REPORT_TOKEN": os.environ.get("TERRAPULSE_REPORT_TOKEN"),
        "ADMIN_TOKEN": os.environ.get("TERRAPULSE_ADMIN_TOKEN"),
        "RATE_LIMIT_ENABLED": os.environ.get("RATE_LIMIT_ENABLED", "true").lower() != "false",
        "RATE_LIMIT_PUBLIC_MAX": _safe_int(os.environ.get("RATE_LIMIT_PUBLIC_MAX"), 60),
        "RATE_LIMIT_PUBLIC_WINDOW_SECONDS": _safe_int(
            os.environ.get("RATE_LIMIT_PUBLIC_WINDOW_SECONDS"), 60
        ),
        "RATE_LIMIT_WRITE_MAX": _safe_int(os.environ.get("RATE_LIMIT_WRITE_MAX"), 10),
        "RATE_LIMIT_WRITE_WINDOW_SECONDS": _safe_int(
            os.environ.get("RATE_LIMIT_WRITE_WINDOW_SECONDS"), 60
        ),
        "MAX_CONTENT_LENGTH": 1 * 1024 * 1024,  # 1 MB request body cap
        "TRUST_PROXY_HEADERS": _safe_bool(os.environ.get("TRUST_PROXY_HEADERS"), False),
    }


def _safe_int(value, default):
    try:
        parsed = int(value)
        return parsed if parsed > 0 else default
    except (TypeError, ValueError):
        return default


def _safe_bool(value, default):
    if value is None:
        return default
    return str(value).strip().lower() in {"1", "true", "yes", "on"}


def validate_coordinates(raw_lat, raw_lon):
    """Validate decimal-degree latitude and longitude, rejecting NaN/Inf/out-of-bounds."""
    try:
        latitude = float(raw_lat)
        longitude = float(raw_lon)
    except (TypeError, ValueError):
        return None, None, "Please provide valid lat and lon parameters."

    if not math.isfinite(latitude) or not (-90.0 <= latitude <= 90.0):
        return None, None, "Invalid latitude"

    if not math.isfinite(longitude) or not (-180.0 <= longitude <= 180.0):
        return None, None, "Invalid longitude"

    return latitude, longitude, None


def sanitize_text(value, max_length=500, allow_empty=True):
    """Strip control characters and enforce maximum string length."""
    if value is None:
        return "" if allow_empty else None
    if not isinstance(value, str):
        raise ValueError("Text input must be a string.")
    cleaned = _CONTROL_CHARS_RE.sub("", value).strip()
    if not cleaned and not allow_empty:
        raise ValueError("Text input cannot be empty.")
    if len(cleaned) > max_length:
        raise ValueError(f"Text input exceeds maximum length of {max_length} characters.")
    return cleaned


def validate_enum(value, allowed_values, field_name="value"):
    """Validate that value matches an allowed lowercase enum member."""
    if not isinstance(value, str):
        raise ValueError(f"Invalid {field_name}.")
    normalized = value.strip().lower()
    if normalized not in allowed_values:
        raise ValueError(f"Invalid {field_name}.")
    return normalized


def validate_http_url(value, max_length=500):
    """Validate optional URL, permitting only http/https schemes."""
    if value is None or value == "":
        return None
    cleaned = sanitize_text(value, max_length=max_length, allow_empty=False)
    parsed = urlparse(cleaned)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise ValueError("Invalid URL; only http and https URLs are permitted.")
    return cleaned


class SlidingWindowRateLimiter:
    """Thread-safe in-memory sliding-window rate limiter keyed by client and scope."""

    def __init__(self):
        self._buckets = defaultdict(deque)
        self._lock = threading.Lock()

    def clear(self):
        with self._lock:
            self._buckets.clear()

    def check(self, key, max_requests, window_seconds):
        now = time.monotonic()
        cutoff = now - window_seconds
        with self._lock:
            bucket = self._buckets[key]
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if len(bucket) >= max_requests:
                retry_after = max(1, int(math.ceil(bucket[0] + window_seconds - now)))
                return False, 0, retry_after
            bucket.append(now)
            remaining = max(0, max_requests - len(bucket))
            return True, remaining, 0


def _trust_proxy_headers():
    return bool(current_app.config.get("TRUST_PROXY_HEADERS", False))


def _client_identifier():
    """Resolve the rate-limit client identity.

    Client-supplied forwarding headers are ignored by default because any anonymous
    caller can rotate them. They are only consulted when TRUST_PROXY_HEADERS is
    explicitly enabled for a deployment where every request passes through a trusted
    proxy that overwrites/sanitizes X-Forwarded-For and the app is unreachable directly.
    """
    if _trust_proxy_headers():
        forwarded_for = request.headers.get("X-Forwarded-For", "")
        if forwarded_for:
            # The trusted proxy appends the address it observed last; earlier
            # entries are client-supplied and must never be trusted.
            candidate = forwarded_for.split(",")[-1].strip()
            if candidate:
                return candidate
    return request.remote_addr or "unknown"


def rate_limit(scope="public", max_requests=None, window_seconds=None):
    """Decorator enforcing per-client sliding-window rate limits."""

    def decorator(func):
        @wraps(func)
        def wrapper(*args, **kwargs):
            if not current_app.config.get("RATE_LIMIT_ENABLED", True):
                return func(*args, **kwargs)

            limiter = current_app.extensions.get("rate_limiter")
            if limiter is None:
                return func(*args, **kwargs)

            if scope == "write":
                limit = max_requests or current_app.config.get("RATE_LIMIT_WRITE_MAX", 10)
                window = window_seconds or current_app.config.get(
                    "RATE_LIMIT_WRITE_WINDOW_SECONDS", 60
                )
            else:
                limit = max_requests or current_app.config.get("RATE_LIMIT_PUBLIC_MAX", 60)
                window = window_seconds or current_app.config.get(
                    "RATE_LIMIT_PUBLIC_WINDOW_SECONDS", 60
                )

            key = f"{scope}:{request.endpoint}:{_client_identifier()}"
            allowed, remaining, retry_after = limiter.check(key, limit, window)
            g.rate_limit_headers = {
                "X-RateLimit-Limit": str(limit),
                "X-RateLimit-Remaining": str(remaining),
            }

            if not allowed:
                response = jsonify({
                    "success": False,
                    "error": "Rate limit exceeded. Please try again later.",
                })
                response.status_code = 429
                response.headers["Retry-After"] = str(retry_after)
                response.headers["X-RateLimit-Limit"] = str(limit)
                response.headers["X-RateLimit-Remaining"] = "0"
                return response

            return func(*args, **kwargs)

        return wrapper

    return decorator


def _extract_token():
    auth_header = request.headers.get("Authorization", "").strip()
    if auth_header.lower().startswith("bearer "):
        return auth_header[7:].strip()
    api_key = request.headers.get("X-API-Key", "").strip()
    return api_key or None


def require_auth(roles=None):
    """Require valid Bearer or X-API-Key token from environment config and check role."""
    allowed_roles = set(roles) if roles else {"reporter", "admin"}

    def decorator(func):
        @wraps(func)
        def wrapper(*args, **kwargs):
            token = _extract_token()
            if not token:
                return jsonify({
                    "success": False,
                    "error": "Authentication required.",
                }), 401

            admin_token = current_app.config.get("ADMIN_TOKEN")
            report_token = current_app.config.get("REPORT_TOKEN")

            role = None
            if admin_token and hmac.compare_digest(token, admin_token):
                role = "admin"
            elif report_token and hmac.compare_digest(token, report_token):
                role = "reporter"

            if role is None:
                return jsonify({
                    "success": False,
                    "error": "Invalid authentication credentials.",
                }), 401

            if role not in allowed_roles:
                return jsonify({
                    "success": False,
                    "error": "Insufficient permissions for this operation.",
                }), 403

            g.auth_role = role
            return func(*args, **kwargs)

        return wrapper

    return decorator
