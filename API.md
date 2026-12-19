# EcoTrack REST API Documentation

Base URL (AWS): `https://<api-id>.execute-api.<region>.amazonaws.com/prod`  
Base URL (Local Dev): `http://localhost:3001` (or `/api` via Vite proxy)

## Authentication

- **Public Read Endpoints** (`GET /dashboard`, `GET /readings`, `GET /readings/history`, `GET /alerts`, `GET /locations`, `GET /thresholds`): No authentication required.
- **Protected Admin Endpoints** (`POST /readings`, `POST /alerts/test`, `POST /locations`, `PUT /locations/{id}`, `PUT /thresholds`): Require header:
  ```http
  Authorization: Bearer <Cognito-IdToken>
  ```
  Unauthenticated or expired requests return `401 Unauthorized`.

---

## Endpoints

### 1. `GET /dashboard`
Returns aggregated city-wide metrics, station breakdown, recent alerts, and hourly trends.

**Response `200 OK`:**
```json
{
  "generatedAt": "2026-12-17T15:30:00.000Z",
  "dataDisclaimer": "Contains clearly labeled SIMULATED environmental readings for demonstration and testing.",
  "totals": {
    "locationsCount": 7,
    "activeLocationsCount": 7,
    "simulatedLocationsCount": 7,
    "recentAlertsCount": 15,
    "criticalAlertsCount": 4
  },
  "averages": {
    "aqi": 104,
    "aqiCategory": "Unhealthy for Sensitive Groups",
    "temperature": 27.9,
    "humidity": 61.6,
    "noise": 66.6
  },
  "aqiBreakdown": { "Good": 1, "Moderate": 2, "Unhealthy for Sensitive Groups": 3, "Unhealthy": 1, "Very Unhealthy": 0, "Hazardous": 0 },
  "locations": [],
  "recentAlerts": [],
  "recentTrend": []
}
```

---

### 2. `GET /readings`
Returns the most recent environmental readings across all stations or a specific station.

**Query Parameters:**
- `locationId` (optional, e.g., `WHITEFIELD-01`)
- `limit` (optional, 1–200, default `50`)

**Response `200 OK`:**
```json
{
  "count": 2,
  "readings": [
    {
      "locationId": "WHITEFIELD-01",
      "timestamp": "2026-12-17T10:30:00.000Z",
      "aqi": 145,
      "temperature": 29,
      "humidity": 68,
      "noise": 72,
      "source": "SIMULATED",
      "status": "Unhealthy for Sensitive Groups"
    }
  ]
}
```

---

### 3. `GET /readings/history`
Returns chronological time-series readings for charting.

**Query Parameters:**
- `locationId` (optional; omit for all stations)
- `from` (optional ISO-8601 timestamp; defaults to 7 days ago)
- `to` (optional ISO-8601 timestamp; defaults to now)
- `limit` (optional, 1–1000, default `500`)

**Response `200 OK`:**
```json
{
  "locationId": "WHITEFIELD-01",
  "from": "2026-12-10T10:30:00.000Z",
  "to": "2026-12-17T10:30:00.000Z",
  "count": 56,
  "readings": []
}
```

---

### 4. `POST /readings` *(Admin Auth Required)*
Submits a new environmental reading, updates the station's `latestReading`, evaluates active thresholds, records any triggered alerts, and publishes to Amazon SNS.

**Request Body:**
```json
{
  "locationId": "WHITEFIELD-01",
  "aqi": 165,
  "temperature": 31.2,
  "humidity": 64,
  "noise": 78,
  "source": "SIMULATED",
  "timestamp": "2026-12-17T10:30:00Z"
}
```
Validation rules: `aqi` 0–500, `temperature` -40–70, `humidity` 0–100, `noise` 0–160, `source` in `["SIMULATED", "MANUAL", "SENSOR"]`.

**Response `201 Created`:**
```json
{
  "message": "Reading recorded successfully",
  "reading": { "locationId": "WHITEFIELD-01", "aqi": 165, "status": "Unhealthy", "source": "SIMULATED" },
  "alertsTriggered": 2,
  "alerts": []
}
```

---

### 5. `GET /alerts`
Returns alert history ordered newest-first.

**Query Parameters:**
- `limit` (optional, 1–250, default `100`)
- `severity` (optional: `CRITICAL`, `WARNING`, `TEST`)
- `locationId` (optional)

---

### 6. `POST /alerts/test` *(Admin Auth Required)*
Dispatches a test notification to Amazon SNS and records a `TEST` alert in DynamoDB.

**Request Body (optional):**
```json
{
  "locationId": "SYSTEM-TEST",
  "message": "Judge verification SNS ping"
}
```

---

### 7. `GET /locations`
Lists all monitoring stations with their metadata and latest reading.

---

### 8. `POST /locations` *(Admin Auth Required)*
Registers a new monitoring station. Returns `409 Conflict` if `locationId` already exists.

**Request Body:**
```json
{
  "locationId": "BELLANDUR-01",
  "name": "Bellandur Lake Gate",
  "zone": "South-East Bengaluru",
  "city": "Bengaluru",
  "latitude": 12.9279,
  "longitude": 77.6762,
  "status": "ACTIVE",
  "description": "ORR lakefront monitoring node (SIMULATED)"
}
```

---

### 9. `PUT /locations/{id}` *(Admin Auth Required)*
Updates an existing monitoring station's name, zone, coordinates, status (`ACTIVE` | `INACTIVE` | `MAINTENANCE`), or description.

---

### 10. `GET /thresholds` & `PUT /thresholds`
- `GET /thresholds` returns active alert thresholds from DynamoDB (or SSM Parameter Store default).
- `PUT /thresholds` *(Admin Auth Required)* updates thresholds with validation (`aqiCritical > aqiWarning`, `tempMax > tempMin`, `humidityMax > humidityMin`).

**`PUT /thresholds` Request Body:**
```json
{
  "aqiWarning": 100,
  "aqiCritical": 150,
  "tempMax": 38,
  "tempMin": 10,
  "humidityMax": 85,
  "humidityMin": 20,
  "noiseMax": 75
}
```
