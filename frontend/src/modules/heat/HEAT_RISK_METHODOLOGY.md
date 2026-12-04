# Heat Intelligence Module — Methodology & API Contract

## 1. Non-Validation Notice
The TerraPulse Heat Intelligence score (`0–100`) is a **rule-based, educational hackathon heuristic**. It is **not** clinically, medically, or scientifically validated and does **not** replace official meteorological heat advisories or Wet-Bulb Globe Temperature (WBGT) measurements.

## 2. Live Data Source
All weather metrics are fetched live from the existing Flask backend endpoint:
- `GET /api/weather?lat=<float>&lon=<float>`
- Upstream provider: Open-Meteo (`backend/services/weather_service.py`)

Fields consumed:
- `temperature_2m`
- `apparent_temperature`
- `relative_humidity_2m`
- `wind_speed_10m`
- `wind_direction_10m`
- `weather_code`
- `precipitation` / `rain`
- `time` and `location.timezone`

No mock or hardcoded weather readings are used.

## 3. Scoring Formula & Thresholds
| Component | Max Points | Scale & Thresholds | Assumption |
| --- | ---: | --- | --- |
| Apparent Temperature (`apparent_temperature`) | 45 | `0` at `<= 24°C`, linear to `45` at `>= 42°C` | Primary proxy for perceived thermal strain |
| Air Temperature (`temperature_2m`) | 25 | `0` at `<= 24°C`, linear to `25` at `>= 42°C` | Direct ambient thermal load |
| Relative Humidity (`relative_humidity_2m`) | 20 | `0` at `<= 40%` to `20` at `>= 85%`, multiplied by warmth factor (`0` at `<= 22°C`, `1` at `>= 30°C`) | High humidity impairs sweat evaporation only when air is warm |
| Low-Wind Stagnation (`wind_speed_10m`) | 10 | `10` at `<= 3 km/h` to `0` at `>= 20 km/h`, multiplied by warmth factor (`0` at `<= 24°C`, `1` at `>= 30°C`) | Calm air traps heat around the body in warm weather |

### Risk Tiers
- `0–24`: **Low**
- `25–49`: **Moderate**
- `50–74`: **High**
- `75–100`: **Very High**

### Missing-Data Policy
- If `temperature_2m` or `apparent_temperature` is missing or non-numeric, no score is invented (`status: "unavailable"`).
- If `relative_humidity_2m` or `wind_speed_10m` is missing, the score is normalized over the available weight (`rawScore / availableMaxWeight * 100`) and marked `confidence: "partial"`.

## 4. Proposed Coordination Contract (`feature/backend-risk-engine`)
Shared backend files were left untouched on `feature/heat-intelligence`. When coordinating a future backend risk endpoint, `heatRiskEngine.js` aligns with `risk_assessments` in `backend/database/schema.sql`:

```json
GET /api/risk/heat?lat=28.6139&lon=77.2090
{
  "success": true,
  "risk_type": "heat",
  "risk_score": 68,
  "risk_level": "High",
  "confidence": "full",
  "factors": [],
  "recommendations": []
}
```
