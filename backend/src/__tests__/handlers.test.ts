import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { APIGatewayProxyEvent } from 'aws-lambda';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { handler as alertsHandler } from '../handlers/alerts';
import { handler as dashboardHandler } from '../handlers/dashboard';
import { handler as locationsHandler } from '../handlers/locations';
import { getReadingsHandler, postReadingHandler } from '../handlers/readings';
import { handler as thresholdsHandler } from '../handlers/thresholds';
import { evaluateReadingThresholds } from '../lib/alerts-engine';
import { classifyAqi, DEFAULT_THRESHOLDS } from '../lib/aqi';
import { LocalFileRepository, setRepositoryForTesting } from '../lib/repository';

function mockEvent(overrides: Partial<APIGatewayProxyEvent> = {}): APIGatewayProxyEvent {
  return {
    body: null,
    headers: {},
    multiValueHeaders: {},
    httpMethod: 'GET',
    isBase64Encoded: false,
    path: '/',
    pathParameters: null,
    queryStringParameters: null,
    multiValueQueryStringParameters: null,
    stageVariables: null,
    resource: '/',
    requestContext: {} as APIGatewayProxyEvent['requestContext'],
    ...overrides,
  };
}

describe('EcoTrack Backend Handlers & Alert Engine', () => {
  let tempDir: string;
  let tempDbPath: string;

  beforeEach(() => {
    process.env.IS_LOCAL_DEV = 'true';
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ecotrack-test-'));
    tempDbPath = path.join(tempDir, 'db.json');
    setRepositoryForTesting(new LocalFileRepository(tempDbPath));
  });

  afterEach(() => {
    setRepositoryForTesting(null);
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('classifies AQI values accurately across standard EPA bands', () => {
    expect(classifyAqi(35)).toBe('Good');
    expect(classifyAqi(75)).toBe('Moderate');
    expect(classifyAqi(125)).toBe('Unhealthy for Sensitive Groups');
    expect(classifyAqi(175)).toBe('Unhealthy');
    expect(classifyAqi(250)).toBe('Very Unhealthy');
    expect(classifyAqi(350)).toBe('Hazardous');
  });

  it('evaluates threshold violations and tags simulated source', () => {
    const violations = evaluateReadingThresholds(
      {
        locationId: 'WHITEFIELD-01',
        timestamp: '2026-12-17T10:30:00Z',
        aqi: 165,
        temperature: 39,
        humidity: 60,
        noise: 80,
        source: 'SIMULATED',
        status: 'Unhealthy',
      },
      { ...DEFAULT_THRESHOLDS, updatedAt: '2026-12-17T00:00:00Z', updatedBy: 'test' },
      'Whitefield'
    );

    expect(violations).toHaveLength(3);
    expect(violations.map((v) => v.metric)).toEqual(['aqi', 'temperature', 'noise']);
    expect(violations[0].severity).toBe('CRITICAL');
    expect(violations[0].message).toContain('[SIMULATED]');
  });

  it('rejects unauthenticated requests to protected admin routes with 401', async () => {
    const res = await locationsHandler(
      mockEvent({
        httpMethod: 'POST',
        path: '/locations',
        body: JSON.stringify({
          locationId: 'TEST-01',
          name: 'Test Station',
          zone: 'Central',
          latitude: 12.97,
          longitude: 77.59,
        }),
      })
    );
    expect(res.statusCode).toBe(401);
  });

  it('supports full location -> reading -> threshold alert -> dashboard -> history flow', async () => {
    const authHeaders = { Authorization: 'Bearer ecotrack-local-admin:judge@aws.test' };

    // 1. Create a location
    const createLocRes = await locationsHandler(
      mockEvent({
        httpMethod: 'POST',
        path: '/locations',
        headers: authHeaders,
        body: JSON.stringify({
          locationId: 'WHITEFIELD-01',
          name: 'Whitefield ITPL',
          zone: 'East',
          city: 'Bengaluru',
          latitude: 12.9698,
          longitude: 77.75,
        }),
      })
    );
    expect(createLocRes.statusCode).toBe(201);

    // 2. Submit a reading crossing AQI critical threshold
    const postReadingRes = await postReadingHandler(
      mockEvent({
        httpMethod: 'POST',
        path: '/readings',
        headers: authHeaders,
        body: JSON.stringify({
          locationId: 'WHITEFIELD-01',
          aqi: 180,
          temperature: 30,
          humidity: 65,
          noise: 70,
          source: 'SIMULATED',
        }),
      })
    );
    expect(postReadingRes.statusCode).toBe(201);
    const readingPayload = JSON.parse(postReadingRes.body);
    expect(readingPayload.alertsTriggered).toBe(1);
    expect(readingPayload.reading.source).toBe('SIMULATED');

    // 3. Verify dashboard reflects the reading & alert
    const dashRes = await dashboardHandler(mockEvent({ httpMethod: 'GET', path: '/dashboard' }));
    expect(dashRes.statusCode).toBe(200);
    const dash = JSON.parse(dashRes.body);
    expect(dash.totals.locationsCount).toBe(1);
    expect(dash.totals.simulatedLocationsCount).toBe(1);
    expect(dash.averages.aqi).toBe(180);
    expect(dash.recentAlerts).toHaveLength(1);

    // 4. Verify readings history endpoint
    const historyRes = await getReadingsHandler(
      mockEvent({
        httpMethod: 'GET',
        path: '/readings/history',
        queryStringParameters: { locationId: 'WHITEFIELD-01' },
      })
    );
    expect(historyRes.statusCode).toBe(200);
    expect(JSON.parse(historyRes.body).count).toBe(1);

    // 5. Update thresholds and send test alert
    const putThreshRes = await thresholdsHandler(
      mockEvent({
        httpMethod: 'PUT',
        path: '/thresholds',
        headers: authHeaders,
        body: JSON.stringify({
          aqiWarning: 90,
          aqiCritical: 140,
          tempMax: 37,
          tempMin: 12,
          humidityMax: 85,
          humidityMin: 20,
          noiseMax: 72,
        }),
      })
    );
    expect(putThreshRes.statusCode).toBe(200);

    const testAlertRes = await alertsHandler(
      mockEvent({
        httpMethod: 'POST',
        path: '/alerts/test',
        headers: authHeaders,
        body: JSON.stringify({ message: 'SNS test ping' }),
      })
    );
    expect(testAlertRes.statusCode).toBe(201);
  });

  it('rejects invalid reading payloads with 400 validation errors', async () => {
    const res = await postReadingHandler(
      mockEvent({
        httpMethod: 'POST',
        path: '/readings',
        headers: { Authorization: 'Bearer ecotrack-local-admin:judge@aws.test' },
        body: JSON.stringify({
          locationId: 'WHITEFIELD-01',
          aqi: 999, // exceeds 500 max
          temperature: 25,
          humidity: 50,
          noise: 60,
        }),
      })
    );
    expect(res.statusCode).toBe(400);
  });
});
