import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../src/server.mjs';
import { createSimulationProvider } from '../src/providers/simulation.mjs';

test('HTTP API serves the web console, OpenAPI contract, health, and analysis', async (t) => {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));

  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const homepage = await fetch(baseUrl);
  assert.equal(homepage.status, 200);
  assert.match(homepage.headers.get('content-security-policy'), /default-src 'self'/);
  assert.match(await homepage.text(), /ORIGINE FOURNISSEUR À VÉRIFIER/);

  const frontend = await fetch(`${baseUrl}/app.js`);
  assert.equal(frontend.status, 200);
  assert.match(frontend.headers.get('content-type'), /javascript/);

  const openapi = await fetch(`${baseUrl}/openapi.json`);
  assert.equal(openapi.status, 200);
  const contract = await openapi.json();
  assert.equal(contract.openapi, '3.1.0');
  assert.ok(contract.paths['/api/v1/anti-cheat/analyze']);

  const health = await fetch(`${baseUrl}/health`);
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { status: 'ok' });

  const invalidType = await fetch(`${baseUrl}/api/v1/analyze`, {
    method: 'POST',
    body: '{}'
  });
  assert.equal(invalidType.status, 415);

  const oversized = await fetch(`${baseUrl}/api/v1/analyze`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: ' '.repeat(9000)
  });
  assert.equal(oversized.status, 413);

  const valid = await fetch(`${baseUrl}/api/v1/analyze`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      matchDurationSeconds: 900,
      shotsFired: 40,
      hits: 20,
      headshots: 5,
      actionsPerSecond: 4
    })
  });
  assert.equal(valid.status, 200);
  const analysis = await valid.json();
  assert.equal(analysis.data.status, 'no_strong_signal');
  assert.equal(analysis.meta.dataSource, 'synthetic');
});

test('simulation API exposes paginated catalog, player, match, and ranking data', async (t) => {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));

  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const catalog = await (await fetch(`${baseUrl}/api/v1/catalog/games`)).json();
  assert.equal(catalog.meta.mode, 'simulation');
  assert.equal(catalog.meta.official, false);
  assert.equal(catalog.data.length, 3);

  const playersPage = await (await fetch(`${baseUrl}/api/v1/players?limit=2&offset=1`)).json();
  assert.equal(playersPage.data.length, 2);
  assert.deepEqual(playersPage.pagination, { limit: 2, offset: 1, total: 8 });

  const player = await (await fetch(`${baseUrl}/api/v1/players/demo-player-001`)).json();
  assert.equal(player.data.id, 'demo-player-001');

  const stats = await (await fetch(`${baseUrl}/api/v1/players/demo-player-001/stats`)).json();
  assert.equal(stats.data.playerId, 'demo-player-001');

  const matches = await (
    await fetch(`${baseUrl}/api/v1/matches?playerId=demo-player-001`)
  ).json();
  assert.ok(matches.data.length > 0);
  assert.ok(matches.data.every((match) => match.playerId === 'demo-player-001'));

  const rankings = await (await fetch(`${baseUrl}/api/v1/rankings?gameId=demo-fortnite`)).json();
  assert.ok(rankings.data.length > 0);
  assert.ok(rankings.data.every((entry) => entry.gameId === 'demo-fortnite'));
});

test('configured authorization denies protected API routes but leaves liveness public', async (t) => {
  const server = createServer({
    provider: createSimulationProvider(),
    authorizeRequest: async () => false
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));

  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const denied = await fetch(`${baseUrl}/api/v1/catalog/games`);
  assert.equal(denied.status, 401);
  assert.equal((await denied.json()).error, 'Authentification requise.');

  const health = await fetch(`${baseUrl}/health`);
  assert.equal(health.status, 200);
});
