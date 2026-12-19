import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { dispatchSnsAlert, evaluateReadingThresholds } from '../lib/alerts-engine';
import { classifyAqi } from '../lib/aqi';
import { verifyAdminRequest } from '../lib/auth';
import { jsonResponse, parseJsonBody } from '../lib/http';
import { getRepository } from '../lib/repository';
import { createReadingSchema } from '../lib/validation';
import type { AlertRecord, EnvironmentalReading } from '../types/domain';

export async function getReadingsHandler(
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  if (event.httpMethod === 'OPTIONS') {
    return jsonResponse(204, {}, event);
  }

  try {
    const repo = getRepository();
    const qs = event.queryStringParameters || {};
    const path = event.path || '';

    if (path.endsWith('/history')) {
      const locationId = qs.locationId?.trim().toUpperCase() || undefined;
      const from = qs.from?.trim() || undefined;
      const to = qs.to?.trim() || undefined;
      const limit = Math.min(Math.max(Number(qs.limit) || 500, 1), 1000);

      const items = await repo.getReadingsHistory({ locationId, from, to, limit });
      return jsonResponse(
        200,
        {
          locationId: locationId || 'ALL',
          from: from || null,
          to: to || null,
          count: items.length,
          readings: items,
        },
        event
      );
    }

    const locationId = qs.locationId?.trim().toUpperCase() || undefined;
    const limit = Math.min(Math.max(Number(qs.limit) || 50, 1), 200);
    const readings = await repo.getLatestReadings(limit, locationId);

    return jsonResponse(
      200,
      {
        count: readings.length,
        readings,
      },
      event
    );
  } catch (err) {
    console.error('getReadingsHandler error:', err);
    return jsonResponse(500, { error: 'Failed to retrieve readings' }, event);
  }
}

export async function postReadingHandler(
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  if (event.httpMethod === 'OPTIONS') {
    return jsonResponse(204, {}, event);
  }

  const authCheck = await verifyAdminRequest(event);
  if (!authCheck.ok) {
    return jsonResponse(authCheck.statusCode, { error: authCheck.message }, event);
  }

  const parsedBody = parseJsonBody(event.body);
  if (!parsedBody.ok) {
    return jsonResponse(400, { error: parsedBody.error }, event);
  }

  const validation = createReadingSchema.safeParse(parsedBody.data);
  if (!validation.success) {
    return jsonResponse(
      400,
      {
        error: 'Invalid reading payload',
        details: validation.error.flatten().fieldErrors,
      },
      event
    );
  }

  try {
    const repo = getRepository();
    const input = validation.data;
    const location = await repo.getLocationById(input.locationId);
    if (!location) {
      return jsonResponse(
        404,
        { error: `Monitoring location '${input.locationId}' does not exist` },
        event
      );
    }

    const reading: EnvironmentalReading = {
      locationId: input.locationId,
      timestamp: input.timestamp,
      aqi: Math.round(input.aqi),
      temperature: Number(input.temperature.toFixed(1)),
      humidity: Number(input.humidity.toFixed(1)),
      noise: Number(input.noise.toFixed(1)),
      source: input.source,
      status: classifyAqi(input.aqi),
      createdAt: new Date().toISOString(),
    };

    await repo.saveReading(reading);

    const thresholds = await repo.getThresholds();
    const violations = evaluateReadingThresholds(reading, thresholds, location.name);
    const triggeredAlerts: AlertRecord[] = [];

    for (const violation of violations) {
      const alertRecord = await dispatchSnsAlert({
        subject: `[EcoTrack ${violation.severity}] ${location.name} - ${violation.metric.toUpperCase()}`,
        alert: {
          locationId: reading.locationId,
          locationName: location.name,
          metric: violation.metric,
          value: violation.value,
          threshold: violation.threshold,
          severity: violation.severity,
          message: violation.message,
          source: reading.source,
          timestamp: reading.timestamp,
        },
      });
      await repo.saveAlert(alertRecord);
      triggeredAlerts.push(alertRecord);
    }

    return jsonResponse(
      201,
      {
        message: 'Reading recorded successfully',
        reading,
        alertsTriggered: triggeredAlerts.length,
        alerts: triggeredAlerts,
      },
      event
    );
  } catch (err) {
    console.error('postReadingHandler error:', err);
    return jsonResponse(500, { error: 'Failed to record environmental reading' }, event);
  }
}
