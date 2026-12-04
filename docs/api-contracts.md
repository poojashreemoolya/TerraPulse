# TerraPulse API Contracts

This document defines the HTTP and JSON contracts for the TerraPulse Flask backend (`backend/`) so frontend, map, and reporting teammates (Members 2, 3, and 4) can integrate consistently.

- **Local Backend Base URL**: `http://127.0.0.1:5000`
- **Frontend Vite Proxy** (`frontend/vite.config.js`): All `/api/*` requests from the React app are proxied to `http://127.0.0.1:5000`. Use relative paths like `/api/weather?...` in frontend `fetch()` calls.

> **Implementation Status Legend**
> - **IMPLEMENTED**: Active in the current codebase (`backend/app.py`, `backend/routes/weather_routes.py`, `backend/routes/climate_routes.py`, `backend/services/weather_service.py`, `backend/services/climate_features_service.py`, `backend/services/security.py`).
> - **NOT IMPLEMENTED YET**: Proposed contract for upcoming phases. Calling these endpoints currently returns `404 Resource not found.`

---

## 1. Shared Conventions

### 1.1 Coordinate & GeoJSON Conventions
- **API Query & JSON Fields**: Always use decimal degrees with `latitude` (or query param `lat`) in `[-90, 90]` and `longitude` (or query param `lon`) in `[-180, 180]`.
  - Non-numeric values, `NaN`, `Infinity`, and out-of-range numbers are rejected with `400 Bad Request`.
- **Leaflet vs. GeoJSON Order**:
  - Leaflet helpers like `L.latLng(lat, lon)` expect `[latitude, longitude]`.
  - GeoJSON geometries (`Point`, `Polygon`, `FeatureCollection`) follow RFC 7946 and MUST use **`[longitude, latitude]`** order.

### 1.2 Risk Score & Category Conventions
- **Risk Score Range**: `0` to `100` (floating-point number stored in `risk_assessments.risk_score`).
- **Application Risk Categories**:
  - `0–24`: `low` (Low)
  - `25–49`: `moderate` (Moderate)
  - `50–74`: `high` (High)
  - `75–100`: `critical` (Critical)
  - > **Disclaimer**: These ranges and labels are **application conventions** for UI grouping and alerting; they are **not** scientifically validated hazard thresholds.
- **Risk Assessment Structure** (`risk_assessments` table & planned risk responses):
  - `risk_type`: `"heat"` | `"flood"`
  - `risk_score`: number (`0`–`100`)
  - `risk_level`: `"low"` | `"moderate"` | `"high"` | `"critical"`
  - `assessment_details`: JSON object with `factors`, `data_sources`, `limitations`, and `recommendations`.

### 1.3 Community Report Statuses & Constraints
Aligned with `community_reports` in `backend/database/schema.sql`:
- `report_type` (required): `"heat"` | `"waterlogging"` | `"flood"`
- `severity` (required): `"low"` | `"medium"` | `"high"`
- `verification_status`:
  - `"unverified"` *(default on creation)*
  - `"under_review"`
  - `"community_corroborated"`
  - `"verified"`
  - `"resolved"`

### 1.4 JSON Response, Security & Error Conventions
- **Content-Type**: All endpoints produce `application/json`.
- **Standard Error Envelope**:
  ```json
  {
    "success": false,
    "error": "Human-readable error message without internal stack traces or DB paths."
  }
  ```
- **Common HTTP Status Codes**:
  - `200 OK` / `201 Created`: Request succeeded.
  - `400 Bad Request`: Invalid or missing query parameters / JSON fields.
  - `401 Unauthorized`: Missing or invalid token on protected endpoints (`Authorization: Bearer <token>` or `X-API-Key: <token>`).
  - `403 Forbidden`: Valid token lacking required role (`reporter` vs `admin`).
  - `404 Not Found`: Unknown route or missing resource.
  - `405 Method Not Allowed`: Unsupported HTTP method.
  - `413 Payload Too Large`: Request body exceeds 1 MB.
  - `429 Too Many Requests`: Rate limit exceeded (includes `Retry-After`, `X-RateLimit-Limit`, `X-RateLimit-Remaining`).
  - `500 Internal Server Error` / `502 Bad Gateway`: Unexpected server or upstream provider failure (sanitized; never leaks stack traces or DB paths).
- **CORS & Auth**: `CORS_ORIGINS` restricts browser origins (never `*` in production) and is **never** a substitute for authentication. Public read-only climate endpoints remain unauthenticated and rate-limited. Browser-based report submission must use a secure user-authentication flow or short-lived backend-issued credentials (never shared `VITE_*` or hardcoded client secrets); administrative tokens must remain strictly server-side.

---

## 2. Implemented Endpoints

### 2.1 `GET /` — Service Metadata `[IMPLEMENTED]`
- **Method & URL**: `GET /`
- **Query Parameters / Body**: None
- **Required / Optional Fields**: None
- **Successful Response (`200 OK`)**:
  ```json
  {
    "project": "TerraPulse",
    "message": "Hyperlocal Climate Risk Intelligence Platform",
    "status": "running"
  }
  ```
- **Error Responses**:
  - `405 Method Not Allowed`: `{ "success": false, "error": "Method not allowed." }`
  - `429 Too Many Requests`: `{ "success": false, "error": "Rate limit exceeded. Please try again later." }`

---

### 2.2 `GET /api/health` — Backend Health Check `[IMPLEMENTED]`
- **Method & URL**: `GET /api/health`
- **Query Parameters / Body**: None
- **Required / Optional Fields**: None
- **Successful Response (`200 OK`)**:
  ```json
  {
    "success": true,
    "status": "running",
    "message": "TerraPulse backend is running!"
  }
  ```
- **Error Responses**:
  - `405 Method Not Allowed`: `{ "success": false, "error": "Method not allowed." }`
  - `429 Too Many Requests`: `{ "success": false, "error": "Rate limit exceeded. Please try again later." }`

---

### 2.3 `GET /api/weather` — Current Weather Snapshot `[IMPLEMENTED]`
Proxies Open-Meteo `current` weather variables (`temperature_2m`, `relative_humidity_2m`, `apparent_temperature`, `precipitation`, `rain`, `weather_code`, `wind_speed_10m`, `wind_direction_10m`) with `timezone=auto`.

- **Method & URL**: `GET /api/weather?lat={latitude}&lon={longitude}`
- **Query Parameters**:
  - `lat` (**required**, float): Latitude in decimal degrees (`-90` to `90`).
  - `lon` (**required**, float): Longitude in decimal degrees (`-180` to `180`).
- **Successful Response (`200 OK`)**:
  ```json
  {
    "success": true,
    "location": {
      "latitude": 12.9716,
      "longitude": 77.5946,
      "timezone": "Asia/Kolkata"
    },
    "current_weather": {
      "time": "2026-12-04T15:00",
      "interval": 900,
      "temperature_2m": 28.4,
      "relative_humidity_2m": 62,
      "apparent_temperature": 30.1,
      "precipitation": 0.0,
      "rain": 0.0,
      "weather_code": 2,
      "wind_speed_10m": 10.4,
      "wind_direction_10m": 90
    },
    "units": {
      "time": "iso8601",
      "interval": "seconds",
      "temperature_2m": "°C",
      "relative_humidity_2m": "%",
      "apparent_temperature": "°C",
      "precipitation": "mm",
      "rain": "mm",
      "weather_code": "wmo code",
      "wind_speed_10m": "km/h",
      "wind_direction_10m": "°"
    }
  }
  ```
- **Error Responses**:
  - `400 Bad Request` (missing or non-numeric):
    ```json
    { "success": false, "error": "Please provide valid lat and lon parameters." }
    ```
  - `400 Bad Request` (latitude out of `[-90, 90]` or `NaN`/`Inf`):
    ```json
    { "success": false, "error": "Invalid latitude" }
    ```
  - `400 Bad Request` (longitude out of `[-180, 180]` or `NaN`/`Inf`):
    ```json
    { "success": false, "error": "Invalid longitude" }
    ```
  - `429 Too Many Requests`:
    ```json
    { "success": false, "error": "Rate limit exceeded. Please try again later." }
    ```
  - `502 Bad Gateway` (Open-Meteo request/response failure):
    ```json
    { "success": false, "error": "Unable to retrieve weather data from upstream service." }
    ```

---

### 2.4 `GET /api/climate/context` — Recent & Forecast Climate Context `[IMPLEMENTED]`
Aggregates Open-Meteo `past_days=3` recent model data and `forecast_days=3` forward forecast data into recent and forecast climate features with per-window data-quality coverage and explicit limitations. Does **not** compute risk scores. Public, rate-limited.

- **Method & URL**: `GET /api/climate/context?lat={latitude}&lon={longitude}`
- **Query Parameters**:
  - `lat` (**required**, float): Latitude in decimal degrees (`-90` to `90`).
  - `lon` (**required**, float): Longitude in decimal degrees (`-180` to `180`).
- **Successful Response (`200 OK`)**:
  ```json
  {
    "success": true,
    "location": {
      "latitude": 12.9716,
      "longitude": 77.5946,
      "timezone": "Asia/Kolkata",
      "timezone_abbreviation": "IST",
      "utc_offset_seconds": 19800
    },
    "reference_time": "2026-12-04T15:00:00+05:30",
    "recent_context": {
      "past_24h_rain_mm": 12.0,
      "past_72h_rain_mm": 36.0,
      "past_24h_max_temp_c": 28.0,
      "past_night_min_temp_c": 21.0
    },
    "forecast_context": {
      "next_6h_rain_mm": 8.0,
      "next_24h_rain_mm": 26.0,
      "next_24h_peak_rain_mm_per_hr": 3.0,
      "next_24h_max_apparent_temp_c": 34.5,
      "next_24h_max_uv_index": 7.5
    },
    "units": {
      "past_24h_rain_mm": "mm",
      "past_72h_rain_mm": "mm",
      "past_24h_max_temp_c": "°C",
      "past_night_min_temp_c": "°C",
      "next_6h_rain_mm": "mm",
      "next_24h_rain_mm": "mm",
      "next_24h_peak_rain_mm_per_hr": "mm",
      "next_24h_max_apparent_temp_c": "°C",
      "next_24h_max_uv_index": ""
    },
    "data_quality": {
      "missing_features": [],
      "partial_features": [],
      "window_coverage": {
        "past_24h_rain_mm": {
          "status": "complete",
          "expected_samples": 24,
          "records_in_window": 24,
          "valid_samples": 24,
          "coverage_ratio": 1.0,
          "expected_duration_hours": 24.0,
          "window_start": "2026-12-03T15:00:00+05:30",
          "window_end": "2026-12-04T15:00:00+05:30"
        }
      }
    },
    "metadata": {
      "source": "Open-Meteo Forecast API",
      "data_sources": [
        "Open-Meteo Forecast API (recent_model_output via past_days)",
        "Open-Meteo Forecast API (forecast_model_output)"
      ],
      "soil_moisture_supported": true,
      "missing_upstream_hourly_variables": [],
      "missing_upstream_daily_variables": [],
      "limitations": [
        "Recent climate context is derived from Open-Meteo past_days model output, not ground-station rain gauges or street sensors.",
        "Hyperlocal drainage capacity, urban tree canopy/shade, and elevation micro-topography are not included in weather model series."
      ]
    }
  }
  ```
- **Error Responses**:
  - `400 Bad Request`: `{ "success": false, "error": "Please provide valid lat and lon parameters." }` | `"Invalid latitude"` | `"Invalid longitude"`
  - `429 Too Many Requests`: `{ "success": false, "error": "Rate limit exceeded. Please try again later." }`
  - `502 Bad Gateway`: `{ "success": false, "error": "Unable to retrieve climate data from upstream service." }` | `"Received invalid response from climate service."`

---

## 3. Planned Endpoints (`NOT IMPLEMENTED YET`)

> **Important**: None of the endpoints in Section 3 are implemented yet. All request/response examples below are **strictly illustrative** target contracts for upcoming phases and will currently return `404 Resource not found.`

---

### 3.1 `GET /api/locations` — List Monitored Locations `[NOT IMPLEMENTED YET]`
- **Method & URL**: `GET /api/locations`
- **Query Parameters**:
  - `include_geojson` (optional, boolean, default `false`): Include GeoJSON `FeatureCollection` (`[longitude, latitude]`).
- **Successful Response (`200 OK`)**:
  ```json
  {
    "success": true,
    "count": 1,
    "locations": [
      {
        "id": 1,
        "name": "Indiranagar",
        "latitude": 12.9784,
        "longitude": 77.6408,
        "created_at": "2026-12-04T10:00:00Z"
      }
    ]
  }
  ```
- **Error Responses**:
  - `400 Bad Request`: `{ "success": false, "error": "Invalid query parameter." }`
  - `429 Too Many Requests`: `{ "success": false, "error": "Rate limit exceeded. Please try again later." }`
  - `500 Internal Server Error`: `{ "success": false, "error": "Internal server error." }`

---

### 3.2 `GET /api/risk/heat` — Hyperlocal Heat-Risk Assessment `[NOT IMPLEMENTED YET]`
- **Method & URL**: `GET /api/risk/heat`
- **Query Parameters** *(provide either `location_id` OR both `lat` and `lon`)*:
  - `location_id` (optional*, integer): Monitored location ID.
  - `lat` (optional*, float): Latitude in `[-90, 90]`.
  - `lon` (optional*, float): Longitude in `[-180, 180]`.
- **Successful Response (`200 OK`)**:
  ```json
  {
    "success": true,
    "location": {
      "id": 1,
      "name": "Indiranagar",
      "latitude": 12.9784,
      "longitude": 77.6408
    },
    "risk_type": "heat",
    "risk_score": 62.0,
    "risk_level": "high",
    "assessment_details": {
      "factors": {
        "apparent_temperature_c": 38.2,
        "relative_humidity_pct": 54,
        "wind_speed_kmh": 6.0,
        "corroborated_heat_reports": 1
      },
      "data_sources": ["Open-Meteo", "TerraPulse community_reports"],
      "limitations": ["Does not include building-level shade or indoor cooling access."],
      "recommendations": ["Limit strenuous outdoor activity between 12:00 and 16:00."]
    },
    "assessed_at": "2026-12-04T09:30:00Z"
  }
  ```
- **Error Responses**:
  - `400 Bad Request`: `{ "success": false, "error": "Provide either location_id or valid lat and lon parameters." }`
  - `404 Not Found`: `{ "success": false, "error": "Location not found." }`
  - `429 Too Many Requests`: `{ "success": false, "error": "Rate limit exceeded. Please try again later." }`
  - `502 Bad Gateway`: `{ "success": false, "error": "Unable to retrieve weather data from upstream service." }`

---

### 3.3 `GET /api/risk/flood` — Hyperlocal Flood-Risk Assessment `[NOT IMPLEMENTED YET]`
- **Method & URL**: `GET /api/risk/flood`
- **Query Parameters** *(provide either `location_id` OR both `lat` and `lon`)*:
  - `location_id` (optional*, integer): Monitored location ID.
  - `lat` (optional*, float): Latitude in `[-90, 90]`.
  - `lon` (optional*, float): Longitude in `[-180, 180]`.
- **Successful Response (`200 OK`)**:
  ```json
  {
    "success": true,
    "location": {
      "id": 1,
      "name": "Indiranagar",
      "latitude": 12.9784,
      "longitude": 77.6408
    },
    "risk_type": "flood",
    "risk_score": 44.5,
    "risk_level": "moderate",
    "assessment_details": {
      "factors": {
        "current_precipitation_mm": 4.2,
        "antecedent_24h_rain_mm": 28.5,
        "forecast_24h_rain_mm": 35.0,
        "active_waterlogging_reports": 2
      },
      "data_sources": ["Open-Meteo", "TerraPulse community_reports"],
      "limitations": ["Real-time stormwater drain sensor telemetry is not available."],
      "recommendations": ["Avoid low-lying underpasses during peak rainfall."]
    },
    "assessed_at": "2026-12-04T09:30:00Z"
  }
  ```
- **Error Responses**:
  - `400 Bad Request`: `{ "success": false, "error": "Provide either location_id or valid lat and lon parameters." }`
  - `404 Not Found`: `{ "success": false, "error": "Location not found." }`
  - `429 Too Many Requests`: `{ "success": false, "error": "Rate limit exceeded. Please try again later." }`
  - `502 Bad Gateway`: `{ "success": false, "error": "Unable to retrieve weather data from upstream service." }`

---

### 3.4 `GET /api/risk/summary` — Combined Hyperlocal Risk Summary `[NOT IMPLEMENTED YET]`
- **Method & URL**: `GET /api/risk/summary`
- **Query Parameters** *(provide either `location_id` OR both `lat` and `lon`)*:
  - `location_id` (optional*, integer)
  - `lat` (optional*, float): Latitude in `[-90, 90]`.
  - `lon` (optional*, float): Longitude in `[-180, 180]`.
- **Successful Response (`200 OK`)**:
  ```json
  {
    "success": true,
    "location": {
      "id": 1,
      "name": "Indiranagar",
      "latitude": 12.9784,
      "longitude": 77.6408
    },
    "current_weather": {
      "temperature_2m": 28.4,
      "relative_humidity_2m": 62,
      "precipitation": 0.0
    },
    "heat_risk": {
      "risk_type": "heat",
      "risk_score": 62.0,
      "risk_level": "high",
      "assessment_details": {
        "factors": {},
        "data_sources": ["Open-Meteo"],
        "limitations": [],
        "recommendations": []
      }
    },
    "flood_risk": {
      "risk_type": "flood",
      "risk_score": 44.5,
      "risk_level": "moderate",
      "assessment_details": {
        "factors": {},
        "data_sources": ["Open-Meteo"],
        "limitations": [],
        "recommendations": []
      }
    },
    "recent_reports": [],
    "active_alerts": []
  }
  ```
- **Error Responses**:
  - `400 Bad Request`: `{ "success": false, "error": "Provide either location_id or valid lat and lon parameters." }`
  - `404 Not Found`: `{ "success": false, "error": "Location not found." }`
  - `429 Too Many Requests`: `{ "success": false, "error": "Rate limit exceeded. Please try again later." }`
  - `502 Bad Gateway`: `{ "success": false, "error": "Unable to retrieve weather data from upstream service." }`

---

### 3.5 `GET /api/reports` — List Community Reports `[NOT IMPLEMENTED YET]`
- **Method & URL**: `GET /api/reports`
- **Query Parameters** *(all optional)*:
  - `location_id` (optional, integer)
  - `report_type` (optional, string): `"heat"` | `"waterlogging"` | `"flood"`
  - `severity` (optional, string): `"low"` | `"medium"` | `"high"`
  - `verification_status` (optional, string): `"unverified"` | `"under_review"` | `"community_corroborated"` | `"verified"` | `"resolved"`
  - `limit` (optional, integer, default `50`, max `200`)
- **Successful Response (`200 OK`)**:
  ```json
  {
    "success": true,
    "count": 1,
    "reports": [
      {
        "id": 10,
        "location_id": 1,
        "report_type": "waterlogging",
        "latitude": 12.9716,
        "longitude": 77.5946,
        "severity": "medium",
        "description": "Knee-deep water near junction",
        "photo_url": "https://example.com/photo.jpg",
        "verification_status": "unverified",
        "created_at": "2026-12-04T09:15:00Z"
      }
    ]
  }
  ```
- **Error Responses**:
  - `400 Bad Request`: `{ "success": false, "error": "Invalid filter parameter." }`
  - `429 Too Many Requests`: `{ "success": false, "error": "Rate limit exceeded. Please try again later." }`
  - `500 Internal Server Error`: `{ "success": false, "error": "Internal server error." }`

---

### 3.6 `POST /api/reports` — Submit Community Report `[NOT IMPLEMENTED YET]`
- **Method & URL**: `POST /api/reports`
- **Auth & Rate Limit**: Requires authentication and `write`-scope rate limiting. Browser clients must authenticate via a secure user-authentication flow or short-lived backend-issued credentials (never via shared `VITE_*` tokens or browser-embedded secrets). Administrative tokens must stay strictly server-side.
- **Request Body (`application/json`)**:
  - `report_type` (**required**, string): `"heat"` | `"waterlogging"` | `"flood"`
  - `latitude` (**required**, float): Decimal degrees in `[-90, 90]`
  - `longitude` (**required**, float): Decimal degrees in `[-180, 180]`
  - `severity` (**required**, string): `"low"` | `"medium"` | `"high"`
  - `location_id` (optional, integer or `null`)
  - `description` (optional, string, max 500 chars; control characters stripped)
  - `photo_url` (optional, string or `null`; must be `http://` or `https://` if provided)
  ```json
  {
    "location_id": 1,
    "report_type": "waterlogging",
    "latitude": 12.9716,
    "longitude": 77.5946,
    "severity": "medium",
    "description": "Knee-deep water near junction",
    "photo_url": "https://example.com/photo.jpg"
  }
  ```
- **Successful Response (`201 Created`)**:
  ```json
  {
    "success": true,
    "report": {
      "id": 10,
      "location_id": 1,
      "report_type": "waterlogging",
      "latitude": 12.9716,
      "longitude": 77.5946,
      "severity": "medium",
      "description": "Knee-deep water near junction",
      "photo_url": "https://example.com/photo.jpg",
      "verification_status": "unverified",
      "created_at": "2026-12-04T09:15:00Z"
    }
  }
  ```
- **Error Responses**:
  - `400 Bad Request`: `{ "success": false, "error": "Invalid report_type." }`
  - `401 Unauthorized`: `{ "success": false, "error": "Authentication required." }`
  - `403 Forbidden`: `{ "success": false, "error": "Insufficient permissions for this operation." }`
  - `413 Payload Too Large`: `{ "success": false, "error": "Request payload too large." }`
  - `429 Too Many Requests`: `{ "success": false, "error": "Rate limit exceeded. Please try again later." }`

---

### 3.7 `GET /api/alerts` — List Active Alerts `[NOT IMPLEMENTED YET]`
- **Method & URL**: `GET /api/alerts`
- **Query Parameters** *(all optional)*:
  - `location_id` (optional, integer)
  - `severity` (optional, string): `"low"` | `"moderate"` | `"high"` | `"critical"`
  - `include_expired` (optional, boolean, default `false`)
- **Successful Response (`200 OK`)**:
  ```json
  {
    "success": true,
    "count": 1,
    "alerts": [
      {
        "id": 3,
        "location_id": 1,
        "alert_type": "heat",
        "title": "High Heat Risk Advisory",
        "message": "Elevated apparent temperature expected through 17:00 local time.",
        "severity": "high",
        "issued_at": "2026-12-04T08:00:00Z",
        "expires_at": "2026-12-04T18:00:00Z"
      }
    ]
  }
  ```
- **Error Responses**:
  - `400 Bad Request`: `{ "success": false, "error": "Invalid filter parameter." }`
  - `429 Too Many Requests`: `{ "success": false, "error": "Rate limit exceeded. Please try again later." }`
  - `500 Internal Server Error`: `{ "success": false, "error": "Internal server error." }`

---

## 4. Frontend Developer Usage Examples

### 4.1 Works Today (`IMPLEMENTED`)
```javascript
// Health check via Vite /api proxy
const healthRes = await fetch('/api/health');
const healthData = await healthRes.json();

// Current weather for map click coordinates (lat, lon)
const lat = 12.9716;
const lon = 77.5946;
const weatherRes = await fetch(`/api/weather?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`);
const weatherData = await weatherRes.json();

if (!weatherRes.ok || !weatherData.success) {
  console.error('Weather error:', weatherData.error);
} else {
  console.log('Temp (°C):', weatherData.current_weather.temperature_2m);
}
// Climate context (recent + forecast features)
const contextRes = await fetch(`/api/climate/context?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`);
const contextData = await contextRes.json();
```

```bash
# Quick curl checks against local Flask server
curl -s http://127.0.0.1:5000/api/health
curl -s "http://127.0.0.1:5000/api/weather?lat=12.9716&lon=77.5946"
curl -s "http://127.0.0.1:5000/api/climate/context?lat=12.9716&lon=77.5946"
```

### 4.2 Illustrative Planned Integration Pattern (`NOT IMPLEMENTED YET`)
> **Note**: The snippets below are **illustrative only** for endpoints that are **NOT IMPLEMENTED YET**. Never store shared reporter or administrative tokens in `VITE_*` environment variables or browser JavaScript; use a secure user-authentication flow (e.g., HttpOnly session cookies) or short-lived backend-issued credentials.

```javascript
// Illustrative only (NOT IMPLEMENTED YET): reading hyperlocal risk summary
const summaryRes = await fetch(`/api/risk/summary?lat=${lat}&lon=${lon}`);
const summary = await summaryRes.json();

// Illustrative only (NOT IMPLEMENTED YET): submitting a community report
// using a user session / short-lived backend-issued credential
const reportRes = await fetch('/api/reports', {
  method: 'POST',
  credentials: 'include', // e.g., HttpOnly session cookie or short-lived user credential
  headers: {
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    report_type: 'waterlogging',
    latitude: lat,
    longitude: lon,
    severity: 'medium',
    description: 'Roadside drain overflowing',
  }),
});
```
