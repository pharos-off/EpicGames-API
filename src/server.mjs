import { readFile } from 'node:fs/promises';
import { createServer as createHttpServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateMatchStats } from './analyzer.mjs';
import { createSimulationProvider } from './providers/simulation.mjs';
import { loadProvider } from './providers/loader.mjs';

const MAX_BODY_BYTES = 8 * 1024;
const PAGE_SIZE_MAX = 50;
const PUBLIC_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../public');
const WEB_ASSETS = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
  ['/openapi.json', ['openapi.json', 'application/vnd.oai.openapi+json;version=3.1.0']]
]);
const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'content-security-policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
};
const API_ENDPOINTS = [
  'GET /api/v1/catalog/games',
  'GET /api/v1/players',
  'GET /api/v1/players/:playerId',
  'GET /api/v1/players/:playerId/stats',
  'GET /api/v1/matches',
  'GET /api/v1/matches/:matchId',
  'GET /api/v1/rankings',
  'GET /api/v1/anti-cheat/rules',
  'POST /api/v1/anti-cheat/analyze'
];

function sendJson(response, statusCode, body) {
  response.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    ...SECURITY_HEADERS
  });
  response.end(JSON.stringify(body));
}

async function sendWebAsset(response, asset) {
  const [fileName, contentType] = asset;
  const body = await readFile(resolve(PUBLIC_ROOT, fileName));
  response.writeHead(200, {
    'content-type': contentType,
    'cache-control': 'no-cache',
    ...SECURITY_HEADERS
  });
  response.end(body);
}

function sendData(response, metadata, data, statusCode = 200, pagination) {
  sendJson(response, statusCode, {
    meta: metadata,
    data,
    ...(pagination ? { pagination } : {})
  });
}

function sendError(response, statusCode, message, metadata) {
  sendJson(response, statusCode, {
    ...(metadata ? { meta: metadata } : {}),
    error: message
  });
}

function validateMetadata(metadata) {
  if (!metadata || typeof metadata !== 'object' ||
    typeof metadata.mode !== 'string' ||
    typeof metadata.dataSource !== 'string' ||
    typeof metadata.official !== 'boolean' ||
    typeof metadata.notice !== 'string') {
    throw new Error('Provider metadata must include mode, dataSource, official, and notice.');
  }
  return metadata;
}

function getPagination(searchParams) {
  const limit = Number(searchParams.get('limit') ?? 20);
  const offset = Number(searchParams.get('offset') ?? 0);
  if (!Number.isInteger(limit) || limit < 1 || limit > PAGE_SIZE_MAX) {
    return { error: `"limit" doit être un entier entre 1 et ${PAGE_SIZE_MAX}.` };
  }
  if (!Number.isInteger(offset) || offset < 0) {
    return { error: '"offset" doit être un entier positif ou nul.' };
  }
  return { limit, offset };
}

function decodeIdentifier(encodedIdentifier) {
  try {
    const identifier = decodeURIComponent(encodedIdentifier);
    return identifier &&
      identifier.length <= 256 &&
      !/[\/\\\u0000-\u001f]/.test(identifier)
      ? identifier
      : null;
  } catch {
    return null;
  }
}

async function readJsonBody(request) {
  const chunks = [];
  let bytesRead = 0;

  for await (const chunk of request) {
    bytesRead += chunk.length;
    if (bytesRead > MAX_BODY_BYTES) {
      request.resume();
      const error = new Error('Le corps de la requête dépasse la limite de 8 Ko.');
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    const error = new Error('Le corps de la requête doit contenir du JSON valide.');
    error.statusCode = 400;
    throw error;
  }
}

async function handleRequest(request, response, provider, authorizeRequest) {
  const url = new URL(request.url, 'http://localhost');
  const path = url.pathname;

  if (request.method === 'GET' && WEB_ASSETS.has(path)) {
    await sendWebAsset(response, WEB_ASSETS.get(path));
    return;
  }

  if (request.method === 'GET' && path === '/health') {
    sendJson(response, 200, { status: 'ok' });
    return;
  }

  if (path !== '/api/v1' && !path.startsWith('/api/v1/')) {
    sendError(response, 404, 'Route introuvable.');
    return;
  }

  if (await authorizeRequest(request) !== true) {
    sendError(response, 401, 'Authentification requise.');
    return;
  }

  const metadata = validateMetadata(await provider.getMetadata());

  if (request.method === 'GET' && path === '/api/v1') {
    sendData(response, metadata, {
      name: metadata.serviceName ?? 'Fair Play API',
      version: '1.0.0',
      endpoints: API_ENDPOINTS
    });
    return;
  }

  if (request.method === 'GET' && path === '/api/v1/catalog/games') {
    sendData(response, metadata, await provider.getCatalog());
    return;
  }

  if (request.method === 'GET' && path === '/api/v1/players') {
    const page = getPagination(url.searchParams);
    if (page.error) {
      sendError(response, 400, page.error, metadata);
      return;
    }
    const result = await provider.listPlayers(page);
    sendData(response, metadata, result.items, 200, {
      limit: page.limit,
      offset: page.offset,
      total: result.total
    });
    return;
  }

  const playerRoute = path.match(/^\/api\/v1\/players\/([^/]+)(\/stats)?$/);
  if (request.method === 'GET' && playerRoute) {
    const [, encodedPlayerId, statsRoute] = playerRoute;
    const playerId = decodeIdentifier(encodedPlayerId);
    if (!playerId) {
      sendError(response, 400, 'Identifiant de joueur invalide.', metadata);
      return;
    }
    const playerData = statsRoute
      ? await provider.getPlayerStats(playerId)
      : await provider.getPlayer(playerId);
    if (!playerData) {
      sendError(response, 404, 'Joueur introuvable.', metadata);
      return;
    }
    sendData(response, metadata, playerData);
    return;
  }

  if (request.method === 'GET' && path === '/api/v1/matches') {
    const page = getPagination(url.searchParams);
    if (page.error) {
      sendError(response, 400, page.error, metadata);
      return;
    }
    const result = await provider.listMatches({
      ...page,
      playerId: url.searchParams.get('playerId') || undefined,
      gameId: url.searchParams.get('gameId') || undefined
    });
    sendData(response, metadata, result.items, 200, {
      limit: page.limit,
      offset: page.offset,
      total: result.total
    });
    return;
  }

  const matchRoute = path.match(/^\/api\/v1\/matches\/([^/]+)$/);
  if (request.method === 'GET' && matchRoute) {
    const matchId = decodeIdentifier(matchRoute[1]);
    if (!matchId) {
      sendError(response, 400, 'Identifiant de match invalide.', metadata);
      return;
    }
    const match = await provider.getMatch(matchId);
    if (!match) {
      sendError(response, 404, 'Match introuvable.', metadata);
      return;
    }
    sendData(response, metadata, match);
    return;
  }

  if (request.method === 'GET' && path === '/api/v1/rankings') {
    const page = getPagination(url.searchParams);
    if (page.error) {
      sendError(response, 400, page.error, metadata);
      return;
    }
    const result = await provider.listRankings({
      ...page,
      gameId: url.searchParams.get('gameId') || undefined
    });
    sendData(response, metadata, result.items, 200, {
      limit: page.limit,
      offset: page.offset,
      total: result.total
    });
    return;
  }

  if (request.method === 'GET' && path === '/api/v1/anti-cheat/rules') {
    sendData(response, metadata, await provider.listAnalysisRules());
    return;
  }

  if (request.method === 'POST' &&
    (path === '/api/v1/analyze' || path === '/api/v1/anti-cheat/analyze')) {
    if (!request.headers['content-type']?.toLowerCase().startsWith('application/json')) {
      sendError(response, 415, 'Le type de contenu doit être application/json.', metadata);
      return;
    }

    let stats;
    try {
      stats = await readJsonBody(request);
    } catch (error) {
      if (!error.statusCode) throw error;
      sendError(response, error.statusCode, error.message, metadata);
      return;
    }

    const validationError = validateMatchStats(stats);
    if (validationError) {
      sendError(response, 400, validationError, metadata);
      return;
    }

    sendData(response, metadata, await provider.analyzeMatch(stats));
    return;
  }

  sendError(response, 404, 'Route introuvable.', metadata);
}

export function createServer(options = {}) {
  const provider = options.provider ?? createSimulationProvider();
  const authorizeRequest = options.authorizeRequest ??
    (options.provider ? async () => false : async () => true);
  return createHttpServer((request, response) => {
    handleRequest(request, response, provider, authorizeRequest).catch((error) => {
      console.error('Request failed.', {
        method: request.method,
        route: request.url?.startsWith('/api/v1') ? '/api/v1/*' : request.url?.split('?')[0],
        errorType: error instanceof Error ? error.name : 'UnknownError'
      });
      if (response.headersSent) {
        response.destroy();
        return;
      }
      sendError(response, 500, 'Le fournisseur de données ou le contrôle d’accès a échoué.');
    });
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const port = Number.parseInt(process.env.PORT ?? '3000', 10);
  const host = process.env.HOST ?? '127.0.0.1';

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT doit être un entier compris entre 1 et 65535.');
  }

  const { provider, authorizeRequest } = await loadProvider();
  createServer({ provider, authorizeRequest }).listen(port, host, () => {
    console.log(`Fair Play API disponible sur http://${host}:${port}`);
  });
}
