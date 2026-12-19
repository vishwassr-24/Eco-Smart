import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { verifyAdminRequest } from '../lib/auth';
import { jsonResponse, parseJsonBody } from '../lib/http';
import { getRepository } from '../lib/repository';
import { createLocationSchema, updateLocationSchema } from '../lib/validation';
import type { MonitoringLocation } from '../types/domain';

export async function handler(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  if (event.httpMethod === 'OPTIONS') {
    return jsonResponse(204, {}, event);
  }

  const repo = getRepository();

  if (event.httpMethod === 'GET') {
    try {
      const locations = await repo.getLocations();
      return jsonResponse(200, { count: locations.length, locations }, event);
    } catch (err) {
      console.error('GET /locations error:', err);
      return jsonResponse(500, { error: 'Failed to load locations' }, event);
    }
  }

  if (event.httpMethod === 'POST') {
    const authCheck = await verifyAdminRequest(event);
    if (!authCheck.ok) {
      return jsonResponse(authCheck.statusCode, { error: authCheck.message }, event);
    }

    const parsedBody = parseJsonBody(event.body);
    if (!parsedBody.ok) {
      return jsonResponse(400, { error: parsedBody.error }, event);
    }

    const validation = createLocationSchema.safeParse(parsedBody.data);
    if (!validation.success) {
      return jsonResponse(
        400,
        { error: 'Invalid location payload', details: validation.error.flatten().fieldErrors },
        event
      );
    }

    try {
      const existing = await repo.getLocationById(validation.data.locationId);
      if (existing) {
        return jsonResponse(
          409,
          { error: `Location '${validation.data.locationId}' already exists` },
          event
        );
      }

      const now = new Date().toISOString();
      const newLocation: MonitoringLocation = {
        ...validation.data,
        createdAt: now,
        updatedAt: now,
      };
      await repo.saveLocation(newLocation);

      return jsonResponse(201, { message: 'Location created', location: newLocation }, event);
    } catch (err) {
      console.error('POST /locations error:', err);
      return jsonResponse(500, { error: 'Failed to create location' }, event);
    }
  }

  if (event.httpMethod === 'PUT') {
    const authCheck = await verifyAdminRequest(event);
    if (!authCheck.ok) {
      return jsonResponse(authCheck.statusCode, { error: authCheck.message }, event);
    }

    const rawId = event.pathParameters?.id || event.path?.split('/').pop();
    const locationId = rawId?.trim().toUpperCase();
    if (!locationId) {
      return jsonResponse(400, { error: 'Location ID path parameter is required' }, event);
    }

    const parsedBody = parseJsonBody(event.body);
    if (!parsedBody.ok) {
      return jsonResponse(400, { error: parsedBody.error }, event);
    }

    const validation = updateLocationSchema.safeParse(parsedBody.data);
    if (!validation.success) {
      return jsonResponse(
        400,
        { error: 'Invalid location update payload', details: validation.error.flatten().fieldErrors },
        event
      );
    }

    try {
      const updated = await repo.updateLocation(locationId, {
        ...validation.data,
        updatedAt: new Date().toISOString(),
      });
      if (!updated) {
        return jsonResponse(404, { error: `Location '${locationId}' not found` }, event);
      }

      return jsonResponse(200, { message: 'Location updated', location: updated }, event);
    } catch (err) {
      console.error('PUT /locations/{id} error:', err);
      return jsonResponse(500, { error: 'Failed to update location' }, event);
    }
  }

  return jsonResponse(405, { error: 'Method not allowed' }, event);
}
