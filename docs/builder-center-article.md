# AWS Builder Center Technical Article Outline & Draft

**Working Title:** *Building EcoTrack: A Least-Privilege, Serverless Smart City Environment Monitor on AWS (S3, CloudFront OAC, DynamoDB Single-Table, Lambda, and SNS)*

**Target Event:** AWS Winter League 2026  
**Target Audience:** Cloud engineers, serverless builders, and smart-city IoT architects

---

## Article Outline

1. **Hook & Problem Statement**
   - Urban air quality, heat islands, and noise pollution require hyper-local visibility, not just city-wide averages.
   - How do you build a real-time environmental monitoring dashboard and alerting pipeline that costs pennies at idle, scales automatically, and enforces strict cloud security?

2. **Architecture Walkthrough (Why Every Service Matters)**
   - **Private S3 + CloudFront with Origin Access Control (OAC)**: Replacing legacy Origin Access Identity (OAI) with SigV4 OAC so the frontend bucket remains 100% private.
   - **API Gateway REST API + TypeScript Lambdas on ARM64**: Sub-second API responses bundled cleanly via `esbuild`.
   - **Amazon DynamoDB Single-Table Design (Zero Scans)**: Storing Locations, Readings, Alerts, and Thresholds in one table with `GSI1` and denormalized `latestReading`.
   - **Amazon SNS + SSM Parameter Store**: Decoupled alerting when thresholds are crossed, with externalized defaults.
   - **Amazon Cognito**: Admin-only authentication for mutating endpoints without building custom auth servers.

3. **Deep Dive: DynamoDB Single-Table Key Design**
   - Explain `PK`/`SK` patterns (`LOCATION#<id>` + `READING#<iso>`) and why `GSI1` eliminates expensive table scans for `/dashboard` and `/alerts`.
   - Show the TypeScript `DynamoRepository` pattern and how denormalizing `latestReading` turns dashboard loads into a single `Query`.

4. **Deep Dive: Threshold Evaluation & SNS Alerting**
   - Code walkthrough of `evaluateReadingThresholds()` and `dispatchSnsAlert()`.
   - Importance of transparency: tagging simulated demo readings explicitly (`source: "SIMULATED"`) end-to-end from DynamoDB to SNS payloads and UI badges.

5. **Security Hardening Checklist**
   - Per-Lambda least-privilege IAM policies (separating read-only vs. write+SNS functions).
   - Zod input validation + `aws-jwt-verify` Cognito JWT verification.
   - CloudFront `ResponseHeadersPolicy` (`HSTS`, `X-Frame-Options: DENY`, `nosniff`).

6. **Local-to-Cloud Developer Experience**
   - Running the exact same Lambda handlers locally with a lightweight Node HTTP emulator + seeded Bengaluru dataset before deploying with `sam deploy`.

7. **Conclusion & Next Steps**
   - Potential evolution: AWS IoT Core MQTT ingestion for physical ESP32/LoRaWAN sensors alongside clearly labeled simulated nodes, DynamoDB TTL for cold reading archival to S3, and CloudWatch Alarms on Lambda errors.

---

## Draft Opening Section (Ready to Publish)

> Urban environmental telemetry often fails at two extremes: expensive always-on servers that sit idle between sensor pings, or hastily built prototypes with public S3 buckets and wildcard IAM roles. For the **AWS Winter League 2026**, I designed **EcoTrack**—a serverless smart city monitoring system tracking AQI, temperature, humidity, and ambient noise across Bengaluru corridors—using production-grade AWS security patterns from day one.
>
> Instead of provisioning public S3 static website hosting, EcoTrack locks down its React + Vite frontend inside a completely private S3 bucket fronted by **Amazon CloudFront with Origin Access Control (OAC)**. API requests flow through **Amazon API Gateway** into Graviton2-powered **AWS Lambda** functions written in TypeScript, backed by a zero-scan **Amazon DynamoDB** single-table schema and real-time **Amazon SNS** threshold notifications...
