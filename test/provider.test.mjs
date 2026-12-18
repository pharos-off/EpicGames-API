import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from '../src/server.mjs';
import { loadProvider } from '../src/providers/loader.mjs';

test('simulation provider is selected by default and exposes the provider contract', async () => {
  const loaded = await loadProvider({});
  assert.equal((await loaded.provider.getMetadata()).mode, 'simulation');
  assert.deepEqual(await loaded.provider.listPlayers({ limit: 1, offset: 0 }).then((result) => result.items.length), 1);
  assert.equal(await loaded.authorizeRequest({}), true);
});

test('internal mode fails closed when provider or authorization modules are missing', async () => {
  await assert.rejects(
    () => loadProvider({ DATA_PROVIDER: 'internal' }),
    /requires INTERNAL_PROVIDER_MODULE and INTERNAL_AUTH_MODULE/
  );
  await assert.rejects(
    () => loadProvider({ DATA_PROVIDER: 'unrecognized' }),
    /must be "simulation" or "internal"/
  );
});

test('internal modules are loaded and authorization is enforced on data routes', async (t) => {
  const { provider, authorizeRequest } = await loadProvider({
    DATA_PROVIDER: 'internal',
    INTERNAL_PROVIDER_MODULE: fileURLToPath(new URL('../fixtures/internal-provider.mjs', import.meta.url)),
    INTERNAL_AUTH_MODULE: fileURLToPath(new URL('../fixtures/internal-auth.mjs', import.meta.url))
  });
  const server = createServer({ provider, authorizeRequest });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));

  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const denied = await fetch(`${baseUrl}/api/v1/catalog/games`);
  assert.equal(denied.status, 401);

  const allowed = await fetch(`${baseUrl}/api/v1/catalog/games`, {
    headers: { 'x-test-auth': 'test-only' }
  });
  assert.equal(allowed.status, 200);
  const response = await allowed.json();
  assert.equal(response.meta.mode, 'internal');
  assert.deepEqual(response.data, [{ id: 'internal-fixture-game' }]);
});
