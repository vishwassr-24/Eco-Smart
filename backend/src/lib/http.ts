import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';

function resolveAllowedOrigin(requestOrigin?: string): string {
  const configuredPrimary = process.env.ALLOWED_ORIGIN?.trim() || '';
  const configuredExtra = process.env.ADDITIONAL_ALLOWED_ORIGIN?.trim() || '';
  const isLocal = process.env.IS_LOCAL_DEV === 'true';

  if (isLocal) {
    return requestOrigin || 'http://localhost:5173';
  }

  const allowed = [configuredPrimary, configuredExtra]
    .flatMap((entry) => entry.split(','))
    .map((s) => s.trim())
    .filter(Boolean);

  if (allowed.length === 0) {
    return '*';
  }

  if (requestOrigin && allowed.includes(requestOrigin)) {
    return requestOrigin;
  }

  return allowed[0];
}

export function buildCorsHeaders(event?: Pick<APIGatewayProxyEvent, 'headers'>): Record<string, string> {
  const originHeader = event?.headers?.origin || event?.headers?.Origin;
  return {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': resolveAllowedOrigin(originHeader),
    'Access-Control-Allow-Headers': 'Content-Type,Authorization,X-Amz-Date,X-Api-Key',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,OPTIONS',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
  };
}

export function jsonResponse(
  statusCode: number,
  body: unknown,
  event?: Pick<APIGatewayProxyEvent, 'headers'>
): APIGatewayProxyResult {
  return {
    statusCode,
    headers: buildCorsHeaders(event),
    body: JSON.stringify(body),
  };
}

export function parseJsonBody<T = unknown>(rawBody: string | null): { ok: true; data: T } | { ok: false; error: string } {
  if (!rawBody) {
    return { ok: false, error: 'Request body is required' };
  }
  try {
    return { ok: true, data: JSON.parse(rawBody) as T };
  } catch {
    return { ok: false, error: 'Invalid JSON payload' };
  }
}
