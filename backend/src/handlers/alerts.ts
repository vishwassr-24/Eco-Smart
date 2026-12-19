import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { dispatchSnsAlert } from '../lib/alerts-engine';
import { verifyAdminRequest } from '../lib/auth';
import { jsonResponse, parseJsonBody } from '../lib/http';
import { getRepository } from '../lib/repository';
import { testAlertSchema } from '../lib/validation';

export async function handler(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  if (event.httpMethod === 'OPTIONS') {
    return jsonResponse(204, {}, event);
  }

  const repo = getRepository();

  if (event.httpMethod === 'GET') {
    try {
      const qs = event.queryStringParameters || {};
      const limit = Math.min(Math.max(Number(qs.limit) || 100, 1), 250);
      const severity = qs.severity?.trim().toUpperCase() || undefined;
      const locationId = qs.locationId?.trim().toUpperCase() || undefined;

      const alerts = await repo.getAlerts({ limit, severity, locationId });
      return jsonResponse(
        200,
        {
          count: alerts.length,
          alerts,
        },
        event
      );
    } catch (err) {
      console.error('GET /alerts error:', err);
      return jsonResponse(500, { error: 'Failed to fetch alerts' }, event);
    }
  }

  if (event.httpMethod === 'POST') {
    const authCheck = await verifyAdminRequest(event);
    if (!authCheck.ok) {
      return jsonResponse(authCheck.statusCode, { error: authCheck.message }, event);
    }

    const parsedBody = event.body ? parseJsonBody(event.body) : { ok: true as const, data: {} };
    if (!parsedBody.ok) {
      return jsonResponse(400, { error: parsedBody.error }, event);
    }

    const validation = testAlertSchema.safeParse(parsedBody.data);
    if (!validation.success) {
      return jsonResponse(
        400,
        { error: 'Invalid test alert payload', details: validation.error.flatten().fieldErrors },
        event
      );
    }

    try {
      const locationId = validation.data.locationId?.toUpperCase() || 'SYSTEM-TEST';
      const customMessage =
        validation.data.message ||
        `[TEST] EcoTrack SNS verification alert triggered by ${authCheck.auth.userEmail}`;

      const alert = await dispatchSnsAlert({
        subject: '[EcoTrack TEST] Smart City Alert Notification Verification',
        alert: {
          locationId,
          locationName: 'EcoTrack Control Center',
          metric: 'system',
          value: 0,
          threshold: 0,
          severity: 'TEST',
          message: customMessage,
          source: 'SYSTEM_TEST',
          timestamp: new Date().toISOString(),
        },
      });

      await repo.saveAlert(alert);

      return jsonResponse(
        201,
        {
          message: alert.snsPublished
            ? 'Test alert dispatched to Amazon SNS and recorded'
            : 'Test alert recorded (SNS dispatch skipped or failed — see snsError)',
          alert,
        },
        event
      );
    } catch (err) {
      console.error('POST /alerts/test error:', err);
      return jsonResponse(500, { error: 'Failed to dispatch test alert' }, event);
    }
  }

  return jsonResponse(405, { error: 'Method not allowed' }, event);
}
