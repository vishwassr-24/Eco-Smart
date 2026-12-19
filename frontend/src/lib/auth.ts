const TOKEN_STORAGE_KEY = 'ecotrack_admin_session';

export interface AdminSession {
  token: string;
  email: string;
  mode: 'cognito' | 'local-dev';
  expiresAt: number;
}

export function isLocalAuthMode(): boolean {
  const clientId = import.meta.env.VITE_COGNITO_CLIENT_ID?.trim();
  const explicitLocal = import.meta.env.VITE_USE_LOCAL_AUTH === 'true';
  return explicitLocal || !clientId;
}

export function getSavedAdminSession(): AdminSession | null {
  try {
    const raw = sessionStorage.getItem(TOKEN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AdminSession;
    if (!parsed.token || parsed.expiresAt < Date.now()) {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearAdminSession(): void {
  sessionStorage.removeItem(TOKEN_STORAGE_KEY);
}

/**
 * Authenticates admin either via Amazon Cognito InitiateAuth (USER_PASSWORD_AUTH)
 * or explicit local development demo session when Cognito Client ID is not configured.
 */
export async function signInAdmin(email: string, password: string): Promise<AdminSession> {
  const trimmedEmail = email.trim();
  if (!trimmedEmail || !password) {
    throw new Error('Email and password are required.');
  }

  if (isLocalAuthMode()) {
    // Explicit local dev mode only (backend enforces IS_LOCAL_DEV === 'true')
    if (password.length < 6) {
      throw new Error('Demo password must be at least 6 characters.');
    }
    const session: AdminSession = {
      token: `ecotrack-local-admin:${trimmedEmail}`,
      email: trimmedEmail,
      mode: 'local-dev',
      expiresAt: Date.now() + 8 * 60 * 60 * 1000,
    };
    sessionStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(session));
    return session;
  }

  const region = import.meta.env.VITE_AWS_REGION || 'ap-south-1';
  const clientId = import.meta.env.VITE_COGNITO_CLIENT_ID;
  const endpoint = `https://cognito-idp.${region}.amazonaws.com/`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-amz-json-1.1',
      'X-Amz-Target': 'AWSCognitoIdentityProviderService.InitiateAuth',
    },
    body: JSON.stringify({
      AuthFlow: 'USER_PASSWORD_AUTH',
      ClientId: clientId,
      AuthParameters: {
        USERNAME: trimmedEmail,
        PASSWORD: password,
      },
    }),
  });

  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.message || payload.__type || 'Cognito sign-in failed');
  }

  if (payload.ChallengeName) {
    throw new Error(
      `Cognito challenge '${payload.ChallengeName}' required. Set a permanent password via AWS CLI admin-set-user-password --permanent.`
    );
  }

  const idToken = payload.AuthenticationResult?.IdToken;
  const expiresIn = Number(payload.AuthenticationResult?.ExpiresIn || 3600);
  if (!idToken) {
    throw new Error('Cognito did not return an ID token.');
  }

  const session: AdminSession = {
    token: idToken,
    email: trimmedEmail,
    mode: 'cognito',
    expiresAt: Date.now() + expiresIn * 1000,
  };
  sessionStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(session));
  return session;
}
