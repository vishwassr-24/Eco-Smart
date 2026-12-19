import http from 'node:http';
import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { handler as dashboardHandler } from '../handlers/dashboard';
import { getReadingsHandler, postReadingHandler } from '../handlers/readings';
import { handler as alertsHandler } from '../handlers/alerts';
import { handler as locationsHandler } from '../handlers/locations';
import { handler as thresholdsHandler } from '../handlers/thresholds';
import { seedDatabase } from '../scripts/seed';
import { getRepository } from '../lib/repository';

process.env.IS_LOCAL_DEV = 'true';

const PORT = Number(process.env.PORT || 3001);

function readBody(req: http.IncomingMessage): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      if (chunks.length === 0) return resolve(null);
      resolve(Buffer.concat(chunks).toString('utf-8'));
    });
    req.on('error', reject);
  });
}

function toApiGatewayEvent(
  req: http.IncomingMessage,
  url: URL,
  body: string | null,
  pathParameters: Record<string, string> | null
): APIGatewayProxyEvent {
  const queryStringParameters: Record<string, string> = {};
  url.searchParams.forEach((value, key) => {
    queryStringParameters[key] = value;
  });

  const headers: Record<string, string> = {};
  for (const [k, v] of Object.entries(req.headers)) {
    if (typeof v === 'string') headers[k] = v;
    else if (Array.isArray(v)) headers[k] = v.join(',');
  }

  return {
    body,
    headers,
    multiValueHeaders: {},
    httpMethod: (req.method || 'GET').toUpperCase(),
    isBase64Encoded: false,
    path: url.pathname,
    pathParameters,
    queryStringParameters: Object.keys(queryStringParameters).length ? queryStringParameters : null,
    multiValueQueryStringParameters: null,
    stageVariables: null,
    resource: url.pathname,
    requestContext: {
      accountId: 'local-dev',
      apiId: 'local-api',
      authorizer: null,
      protocol: 'HTTP/1.1',
      httpMethod: (req.method || 'GET').toUpperCase(),
      identity: {
        accessKey: null,
        accountId: null,
        apiKey: null,
        apiKeyId: null,
        caller: null,
        clientCert: null,
        cognitoAuthenticationProvider: null,
        cognitoAuthenticationType: null,
        cognitoIdentityId: null,
        cognitoIdentityPoolId: null,
        principalOrgId: null,
        sourceIp: req.socket.remoteAddress || '127.0.0.1',
        user: null,
        userAgent: headers['user-agent'] || null,
        userArn: null,
      },
      path: url.pathname,
      stage: 'local',
      requestId: `local-${Date.now()}`,
      requestTimeEpoch: Date.now(),
      resourceId: 'local',
      resourcePath: url.pathname,
    },
  };
}

async function routeRequest(req: http.IncomingMessage, res: http.ServerResponse) {
  const url = new URL(req.url || '/', `http://localhost:${PORT}`);
  const method = (req.method || 'GET').toUpperCase();
  const body = await readBody(req);

  let result: APIGatewayProxyResult;

  if (url.pathname === '/health') {
    result = {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ status: 'ok', mode: 'LOCAL_DEV_SIMULATED' }),
    };
  } else if (url.pathname === '/dashboard') {
    result = await dashboardHandler(toApiGatewayEvent(req, url, body, null));
  } else if (url.pathname === '/readings' || url.pathname === '/readings/history') {
    const event = toApiGatewayEvent(req, url, body, null);
    if (method === 'POST' && url.pathname === '/readings') {
      result = await postReadingHandler(event);
    } else {
      result = await getReadingsHandler(event);
    }
  } else if (url.pathname === '/alerts' || url.pathname === '/alerts/test') {
    result = await alertsHandler(toApiGatewayEvent(req, url, body, null));
  } else if (url.pathname === '/locations') {
    result = await locationsHandler(toApiGatewayEvent(req, url, body, null));
  } else if (url.pathname.startsWith('/locations/')) {
    const id = decodeURIComponent(url.pathname.slice('/locations/'.length));
    result = await locationsHandler(toApiGatewayEvent(req, url, body, { id }));
  } else if (url.pathname === '/thresholds') {
    result = await thresholdsHandler(toApiGatewayEvent(req, url, body, null));
  } else {
    result = {
      statusCode: 404,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ error: `Route not found: ${method} ${url.pathname}` }),
    };
  }

  res.writeHead(result.statusCode, result.headers as Record<string, string>);
  res.end(result.body);
}

async function start() {
  // Auto-seed local dev store if empty so judges/developers get an instant working demo
  const repo = getRepository();
  const existingLocations = await repo.getLocations();
  if (existingLocations.length === 0) {
    console.log('[EcoTrack Local Dev] Empty local database detected — seeding SIMULATED Bengaluru dataset...');
    await seedDatabase(repo);
  }

  const server = http.createServer((req, res) => {
    routeRequest(req, res).catch((err) => {
      console.error('Unhandled local server error:', err);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Internal server error' }));
    });
  });

  server.listen(PORT, () => {
    console.log(`[EcoTrack Local API] Listening on http://localhost:${PORT}`);
    console.log('[EcoTrack Local API] Local dev mode active (IS_LOCAL_DEV=true). Simulated data clearly labeled.');
  });
}

start().catch((err) => {
  console.error('Failed to start local server:', err);
  process.exit(1);
});
