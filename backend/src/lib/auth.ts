import type { APIGatewayProxyEvent } from 'aws-lambda';
import { CognitoJwtVerifier } from 'aws-jwt-verify';

export interface AuthResult {
  authenticated: boolean;
  userEmail: string;
  mode: 'cognito' | 'local-dev';
}

let cachedVerifier: ReturnType<typeof CognitoJwtVerifier.create> | null = null;

function getCognitoVerifier() {
  const userPoolId = process.env.COGNITO_USER_POOL_ID?.trim();
  const clientId = process.env.COGNITO_CLIENT_ID?.trim();

  if (!userPoolId || !clientId) {
    return null;
  }

  if (!cachedVerifier) {
    cachedVerifier = CognitoJwtVerifier.create({
      userPoolId,
      tokenUse: 'id',
      clientId,
    });
  }

  return cachedVerifier;
}

/**
 * Verifies admin authorization for mutating endpoints.
 * - In AWS: validates Cognito ID JWT using aws-jwt-verify.
 * - In local dev (IS_LOCAL_DEV=true only): accepts the explicit local demo token.
 */
export async function verifyAdminRequest(
  event: Pick<APIGatewayProxyEvent, 'headers'>
): Promise<{ ok: true; auth: AuthResult } | { ok: false; statusCode: number; message: string }> {
  const authHeader = event.headers?.authorization || event.headers?.Authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { ok: false, statusCode: 401, message: 'Missing or invalid Authorization Bearer token' };
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return { ok: false, statusCode: 401, message: 'Empty authentication token' };
  }

  // Local dev mode ONLY when explicitly enabled in local environment
  if (process.env.IS_LOCAL_DEV === 'true' && token.startsWith('ecotrack-local-admin:')) {
    const email = token.slice('ecotrack-local-admin:'.length) || 'admin@ecotrack.local';
    return {
      ok: true,
      auth: {
        authenticated: true,
        userEmail: email,
        mode: 'local-dev',
      },
    };
  }

  const verifier = getCognitoVerifier();
  if (!verifier) {
    return {
      ok: false,
      statusCode: 500,
      message: 'Authentication verifier is not configured on this server',
    };
  }

  try {
    const payload = await verifier.verify(token);
    const email = typeof payload.email === 'string' ? payload.email : String(payload.sub);
    return {
      ok: true,
      auth: {
        authenticated: true,
        userEmail: email,
        mode: 'cognito',
      },
    };
  } catch (err) {
    console.warn('JWT verification failed:', err instanceof Error ? err.message : 'unknown error');
    return { ok: false, statusCode: 401, message: 'Invalid or expired admin token' };
  }
}
