import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { verifyAdminRequest } from '../lib/auth';
import { jsonResponse, parseJsonBody } from '../lib/http';
import { getRepository } from '../lib/repository';
import { updateThresholdsSchema } from '../lib/validation';
import type { ThresholdConfig } from '../types/domain';

export async function handler(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  if (event.httpMethod === 'OPTIONS') {
    return jsonResponse(204, {}, event);
  }

  const repo = getRepository();

  if (event.httpMethod === 'GET') {
    try {
      const thresholds = await repo.getThresholds();
      return jsonResponse(200, { thresholds }, event);
    } catch (err) {
      console.error('GET /thresholds error:', err);
      return jsonResponse(500, { error: 'Failed to fetch thresholds' }, event);
    }
  }

  if (event.httpMethod === 'PUT') {
    const authCheck = await verifyAdminRequest(event);
    if (!authCheck.ok) {
      return jsonResponse(authCheck.statusCode, { error: authCheck.message }, event);
    }

    const parsedBody = parseJsonBody(event.body);
    if (!parsedBody.ok) {
      return jsonResponse(400, { error: parsedBody.error }, event);
    }

    const validation = updateThresholdsSchema.safeParse(parsedBody.data);
    if (!validation.success) {
      return jsonResponse(
        400,
        {
          error: 'Invalid thresholds configuration',
          details: validation.error.flatten().fieldErrors,
        },
        event
      );
    }

    try {
      const updated: ThresholdConfig = {
        ...validation.data,
        updatedAt: new Date().toISOString(),
        updatedBy: authCheck.auth.userEmail,
      };
      await repo.saveThresholds(updated);
      return jsonResponse(200, { message: 'Thresholds updated', thresholds: updated }, event);
    } catch (err) {
      console.error('PUT /thresholds error:', err);
      return jsonResponse(500, { error: 'Failed to update thresholds' }, event);
    }
  }

  return jsonResponse(405, { error: 'Method not allowed' }, event);
}
