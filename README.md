# EcoTrack — Smart City Environment Monitoring System

> **AWS Winter League 2026 Main Challenge Submission** (Individual Entry)  
> A serverless, least-privilege smart city telemetry platform built on **Amazon S3 + CloudFront (OAC) + API Gateway + AWS Lambda (TypeScript) + Amazon DynamoDB + Amazon SNS + Amazon Cognito + AWS SSM Parameter Store**.

---

## Transparency Notice: Simulated Data Labeling

In compliance with AWS Winter League 2026 competition rules:
- **No simulated reading is ever presented as live physical sensor data.**
- Every seeded or demo environmental reading carries `"source": "SIMULATED"` in DynamoDB, API responses, alert payloads, and SNS notifications.
- The React UI displays explicit `SIMULATED` badges on tables, map popups, trend charts, alert logs, and a top-level transparency banner whenever simulated stations are active.

---

## Key Features

### Public Dashboard & Interactive City Map
- **City-Wide KPI Cards**: Real-time/simulated averages for AQI (with EPA health category & advisory), Temperature (°C), Humidity (%), and Ambient Noise (dB).
- **Color-Coded AQI Status**: Automatic classification (`Good`, `Moderate`, `Unhealthy for Sensitive Groups`, `Unhealthy`, `Very Unhealthy`, `Hazardous`).
- **Interactive Leaflet Map**: Geo-tagged Bengaluru monitoring stations (`WHITEFIELD-01`, `KORAMANGALA-01`, `INDIRANAGAR-01`, `ECITY-01`, `HEBBAL-01`, `JAYANAGAR-01`, `MG-ROAD-01`) with click-to-inspect popups and station drill-down.
- **Historical Trend Charts**: 24-hour and 7-day Recharts visualizations for AQI, noise, temperature, and humidity per station or city-wide average.

### Smart Alert Engine & Amazon SNS
- **Configurable Thresholds**: Warning/Critical AQI, min/max temperature, min/max humidity, and max noise level stored in DynamoDB (with SSM Parameter Store fallback defaults).
- **Automatic Evaluation**: Every `POST /readings` invocation evaluates active thresholds, records alerts in DynamoDB, and publishes structured JSON notifications to **Amazon SNS**.
- **Alert History Page**: Filterable by severity (`CRITICAL`, `WARNING`, `TEST`) and station ID, showing SNS delivery confirmation.

### Protected Admin Panel (Amazon Cognito)
- **Add & Edit Monitoring Stations** (`POST /locations`, `PUT /locations/{id}`).
- **Submit Readings for Live Demo** (`POST /readings`) — immediately updates map/KPIs and triggers SNS alerts when thresholds are crossed.
- **Configure Alert Thresholds** (`PUT /thresholds`).
- **Test SNS Delivery** (`POST /alerts/test`) & inspect recent notification history.

---

## Architecture Overview

```mermaid
flowchart LR
  User["Citizen / Judge Browser"] -->|HTTPS| CF["Amazon CloudFront + OAC"]
  CF -->|SigV4 Private Origin| S3["Private Amazon S3 Bucket (React SPA)"]
  User -->|REST JSON + Cognito JWT| APIGW["Amazon API Gateway (REST API)"]
  APIGW --> Lambda["AWS Lambda (Node.js 20 TypeScript)"]
  Lambda -->|Single-Table Query/Put/Update| DDB["Amazon DynamoDB (EcoTrackTable + GSI1)"]
  Lambda -->|Default Thresholds| SSM["AWS SSM Parameter Store"]
  Lambda -->|Verify Admin JWT| Cognito["Amazon Cognito User Pool"]
  Lambda -->|Threshold Breach / Test| SNS["Amazon SNS Topic (Email / SMS)"]
  Lambda -->|Structured Logs| CW["Amazon CloudWatch Logs"]
```

For a deep dive into every AWS service, IAM least-privilege boundaries, and DynamoDB single-table key design, read [ARCHITECTURE.md](./ARCHITECTURE.md).

---

## Repository Structure

```text
.
├── infra/
│   ├── template.yaml            # Full AWS SAM Infrastructure as Code
│   └── samconfig.toml.example   # Sample SAM deployment configuration
├── backend/
│   ├── src/
│   │   ├── handlers/            # Lambda entrypoints (dashboard, readings, alerts, locations, thresholds)
│   │   ├── lib/                 # DynamoDB single-table repo, Cognito JWT auth, Zod validation, SNS alert engine
│   │   ├── dev/                 # Local API Gateway emulator server for instant local testing
│   │   ├── scripts/seed.ts      # Simulated Bengaluru dataset seeder (--local / --aws)
│   │   └── __tests__/           # Vitest backend integration & validation tests
│   └── scripts/bundle-lambdas.mjs
├── frontend/
│   ├── src/
│   │   ├── components/          # Navbar, StatusCards, CityMap (Leaflet), TrendCharts (Recharts), LocationsTable, SignInDialog
│   │   ├── pages/               # DashboardPage, MapExplorerPage, AlertsPage, AdminPage
│   │   └── lib/                 # API client, Cognito auth client, AQI classifiers
├── docs/
│   └── builder-center-article.md # AWS Builder Center technical article outline & draft
├── ARCHITECTURE.md
├── API.md
└── DEPLOYMENT.md
```

---

## Quick Start (Local Demo in Under 2 Minutes)

### Prerequisites
- Node.js 20+ and npm 10+

### 1. Install dependencies
```bash
npm run install:all
```

### 2. Seed simulated Bengaluru data (if not already seeded)
```bash
npm run seed:local
```
> Note: The local backend also auto-seeds `backend/.local-db.json` on first boot if empty, tagging every seeded reading with `"source": "SIMULATED"`.

### 3. Start Backend API Emulator + React Frontend
Open two terminals:

**Terminal 1 (Backend API on `http://localhost:3001`):**
```bash
npm run dev:backend
```

**Terminal 2 (Frontend Vite dev server on `http://localhost:5173`):**
```bash
npm run dev:frontend
```

### 4. Demo Flow for Judges (Local or AWS)
1. Open the Dashboard to inspect city-wide AQI, temperature, humidity, noise KPIs, the `SIMULATED` data transparency banner, the Leaflet map, and 7-day Recharts trends.
2. Click **Hebbal Flyover Junction** (`HEBBAL-01`) or **Jayanagar 4th Block Park** (`JAYANAGAR-01`) on the map to compare high-traffic vs. green-canopy stations.
3. Open **Alerts** to review threshold violations and SNS delivery status.
4. Click **Admin Sign In**:
   - **Local Dev Mode**: Use `admin@ecotrack.local` and any password (6+ characters).
   - **AWS Deployed Mode**: Sign in with the Amazon Cognito Admin user created during deployment.
5. In **Admin Panel**, submit a reading with `AQI = 185` for `KORAMANGALA-01`, watch the alert count increment, and inspect the resulting `CRITICAL` alert (and email notification on AWS SNS!).
6. Click **Send Test SNS Notification** to verify end-to-end SNS alerting.

---

## Deploying to AWS (Under 30 Minutes)

See the complete step-by-step guide in [DEPLOYMENT.md](./DEPLOYMENT.md) for both **AWS SAM (IaC)** and **Manual AWS Console** instructions.

Summary commands:
```bash
npm run build:backend
sam build --template-file infra/template.yaml
sam deploy --guided --capabilities CAPABILITY_IAM
```

---

## Testing Checklist & Sample Test Data

### Automated Tests
```bash
npm run test
```
Covers:
- EPA AQI band classification (`Good` through `Hazardous`)
- Threshold evaluation engine (`WARNING` / `CRITICAL` across AQI, temperature, humidity, noise)
- `[SIMULATED]` tagging in generated alert messages
- 401 enforcement on unauthenticated admin routes (`POST /locations`, `PUT /locations/{id}`, `POST /readings`, `PUT /thresholds`, `POST /alerts/test`)
- 400 Zod validation rejection for out-of-range telemetry (`aqi > 500`, invalid coordinates, etc.)
- End-to-end `location -> reading -> alert -> dashboard -> readings/history` flow

### Manual Judge Verification Checklist
- [ ] `GET /dashboard` returns 200 with KPIs, 7 locations, recent alerts, and hourly trend
- [ ] `GET /readings/history?locationId=WHITEFIELD-01` returns chronological time-series readings
- [ ] `POST /readings` without `Authorization` header returns `401`
- [ ] `POST /readings` with valid Admin JWT and `aqi: 185` returns `201` and creates a `CRITICAL` alert + SNS publish
- [ ] `POST /alerts/test` delivers an email to the subscribed SNS endpoint
- [ ] `PUT /thresholds` persists updated thresholds in DynamoDB
- [ ] `POST /locations` and `PUT /locations/{id}` add/update stations on the interactive Leaflet map
- [ ] Private S3 bucket returns `AccessDenied` if accessed directly via S3 URL, while CloudFront HTTPS URL serves the SPA cleanly

### Sample Test Payloads

**Sample `POST /readings` payload (triggers CRITICAL AQI + Noise alert):**
```json
{
  "locationId": "WHITEFIELD-01",
  "aqi": 178,
  "temperature": 31.4,
  "humidity": 62,
  "noise": 81,
  "source": "SIMULATED"
}
```

**Sample `POST /locations` payload:**
```json
{
  "locationId": "SILK-BOARD-01",
  "name": "Central Silk Board Junction",
  "zone": "South Bengaluru",
  "city": "Bengaluru",
  "latitude": 12.9177,
  "longitude": 77.6238,
  "status": "ACTIVE",
  "description": "Major ORR intersection monitor (SIMULATED node)"
}
```
