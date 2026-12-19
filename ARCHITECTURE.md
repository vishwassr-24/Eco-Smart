# EcoTrack Architecture & AWS Services Guide

This document details every AWS service used in **EcoTrack**, why it was chosen, how data flows through the system, and how least-privilege security is enforced.

---

## 1. End-to-End Architecture Diagram

```mermaid
flowchart TB
  subgraph Edge["Edge & Static Hosting (Private Origin)"]
    CF["Amazon CloudFront<br/>HTTPS + Security Headers + SPA Fallback"]
    OAC["Origin Access Control (SigV4)"]
    S3["Amazon S3 Bucket (Private)<br/>Public Access Blocked + AES-256"]
    CF --> OAC --> S3
  end

  subgraph API["API & Identity Layer"]
    APIGW["Amazon API Gateway (REST API)<br/>Throttling: 25 req/s, Burst: 50"]
    Cognito["Amazon Cognito User Pool<br/>Admin-Create-Only + Password Policy"]
  end

  subgraph Compute["Serverless Compute (Node.js 20 · ARM64)"]
    L_Dash["DashboardFunction<br/>Read-Only IAM"]
    L_GetR["GetReadingsFunction<br/>Read-Only IAM"]
    L_PostR["PostReadingFunction<br/>Write + SNS Publish"]
    L_Alerts["AlertsFunction<br/>Alerts + SNS Test"]
    L_Loc["LocationsFunction<br/>Location CRUD"]
    L_Thresh["ThresholdsFunction<br/>Config Read/Write"]
  end

  subgraph Data["Data, Config & Messaging"]
    DDB[("Amazon DynamoDB<br/>EcoTrackTable (Single-Table + GSI1)<br/>PITR + SSE Enabled")]
    SSM["AWS SSM Parameter Store<br/>/ecotrack/prod/default-thresholds"]
    SNS["Amazon SNS Topic<br/>Encrypted + Email/SMS"]
    CW["Amazon CloudWatch Logs<br/>14-Day Retention"]
  end

  Client["Browser (React + Vite + Leaflet + Recharts)"] -->|HTTPS| CF
  Client -->|REST JSON| APIGW
  Client -.->|USER_PASSWORD_AUTH| Cognito
  APIGW --> L_Dash & L_GetR & L_PostR & L_Alerts & L_Loc & L_Thresh
  L_PostR & L_Alerts & L_Loc & L_Thresh -.->|Verify ID JWT| Cognito
  L_Dash & L_GetR & L_PostR & L_Alerts & L_Loc & L_Thresh --> DDB
  L_Dash & L_PostR & L_Thresh --> SSM
  L_PostR & L_Alerts --> SNS
  Compute --> CW
```

---

## 2. AWS Services Breakdown

| AWS Service | Role in EcoTrack | Why Chosen |
| :--- | :--- | :--- |
| **Amazon S3 (Private)** | Stores compiled React static assets (`frontend/dist`) | Durable, zero-server static storage with `BlockPublicAcls`, `BlockPublicPolicy`, `IgnorePublicAcls`, `RestrictPublicBuckets`, AES-256 encryption, and versioning enabled. |
| **Amazon CloudFront + OAC** | Global HTTPS CDN in front of private S3 | Enforces `redirect-to-https`, injects security headers (`HSTS`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`), handles SPA 403/404 -> `/index.html` routing, and signs S3 requests with SigV4 via Origin Access Control (OAC) so S3 stays 100% private. |
| **Amazon API Gateway (REST API)** | Managed HTTP/REST front door (`prod` stage) | Provides structured REST routes, CORS preflight handling, per-method rate throttling (`25 req/s`, burst `50`), and X-Ray tracing. |
| **AWS Lambda (Node.js 20, ARM64)** | Serverless business logic (TypeScript bundled via esbuild) | Pay-per-invocation compute, fast Graviton2 (`arm64`) cold starts, and isolated per-function IAM roles following least privilege. |
| **Amazon DynamoDB** | Primary single-table data store (`EcoTrack-prod`) | Sub-10ms single-digit latency, `PAY_PER_REQUEST` serverless billing, Point-in-Time Recovery (PITR), and server-side encryption. Zero `Scan` operations are used. |
| **Amazon SNS** | Real-time alert notifications (Email / SMS) | Decoupled pub/sub fan-out whenever a reading breaches thresholds or an admin triggers a test alert; supports multiple subscribers without changing Lambda code. |
| **Amazon Cognito** | Admin User Pool & JWT authentication | Eliminates custom password storage; configured with `AllowAdminCreateUserOnly: true` so public users cannot self-register as admins. |
| **AWS SSM Parameter Store** | Externalized default threshold configuration | Avoids hardcoding threshold defaults in code; Lambdas read `/ecotrack/{env}/default-thresholds` as fallback when DynamoDB has no custom override yet. |
| **Amazon CloudWatch Logs** | Centralized Lambda execution logs | Explicit `AWS::Logs::LogGroup` resources with 14-day retention prevent unbounded log storage costs. |

---

## 3. DynamoDB Single-Table Design (`EcoTrackTable`)

Every access pattern is served via `GetItem`, `PutItem`, `UpdateItem`, or `Query` on the base table or `GSI1`. **No `dynamodb:Scan` permission is granted or used anywhere.**

| Entity | `PK` | `SK` | `GSI1PK` | `GSI1SK` | Access Pattern |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Location** | `LOCATION#<id>` | `METADATA` | `LOCATIONS` | `LOCATION#<id>` | `GET /locations`, `GET /dashboard` (includes denormalized `latestReading`) |
| **Reading** | `LOCATION#<id>` | `READING#<iso8601>` | `READINGS` | `<iso8601>#<id>` | `GET /readings`, `GET /readings/history` (time-range `BETWEEN` query) |
| **Alert** | `ALERT#<uuid>` | `METADATA` | `ALERTS` | `<iso8601>#<uuid>` | `GET /alerts` (reverse-chronological `ScanIndexForward: false`) |
| **Thresholds** | `CONFIG#THRESHOLDS` | `CURRENT` | — | — | `GET /thresholds`, `PUT /thresholds` |

### Why Denormalize `latestReading` on Location Items?
When `GET /dashboard` loads, querying `GSI1PK = "LOCATIONS"` returns all stations *and* their latest reading in a single DynamoDB `Query` call (`O(stations)`), avoiding N+1 per-station reading queries.

---

## 4. Least-Privilege IAM Matrix

| Lambda Function | DynamoDB Actions | Other AWS Permissions |
| :--- | :--- | :--- |
| `DashboardFunction` | `GetItem`, `Query` (read-only) | `ssm:GetParameter` on `/ecotrack/{env}/*` |
| `GetReadingsFunction` | `GetItem`, `Query` (read-only) | None |
| `PostReadingFunction` | `GetItem`, `PutItem`, `UpdateItem`, `Query` | `sns:Publish` on `AlertsTopic` only, `ssm:GetParameter` |
| `AlertsFunction` | `GetItem`, `PutItem`, `Query` | `sns:Publish` on `AlertsTopic` only |
| `LocationsFunction` | `GetItem`, `PutItem`, `UpdateItem`, `Query` | None |
| `ThresholdsFunction` | `GetItem`, `PutItem` | `ssm:GetParameter` on `/ecotrack/{env}/*` |

---

## 5. Security Hardening Summary

1. **Private S3 Bucket**: All 4 S3 Block Public Access flags enabled; bucket policy strictly restricts `s3:GetObject` to `cloudfront.amazonaws.com` conditioned on `AWS:SourceArn`.
2. **Strict CORS**: Lambda responses set `Access-Control-Allow-Origin` to the deployed CloudFront distribution origin (`https://<dist>.cloudfront.net`).
3. **Input Validation**: Every `POST` and `PUT` handler validates payloads with **Zod** schemas before touching DynamoDB, returning `400` with structured field errors on invalid ranges or malformed IDs.
4. **Admin Authentication**: All mutating endpoints (`POST /readings`, `POST /locations`, `PUT /locations/{id}`, `PUT /thresholds`, `POST /alerts/test`) validate Cognito ID JWTs using `aws-jwt-verify` in AWS environments.
5. **No Hardcoded Credentials**: Zero AWS keys in code; Lambdas assume execution roles and the frontend uses ephemeral Cognito ID tokens in `sessionStorage`.
