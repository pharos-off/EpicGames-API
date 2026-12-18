import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const contract = JSON.parse(await readFile(new URL('../public/openapi.json', import.meta.url), 'utf8'));

function resolveReference(reference) {
  if (!reference.startsWith('#/')) return undefined;
  return reference.slice(2).split('/').reduce((value, segment) => {
    const key = segment.replace(/~1/g, '/').replace(/~0/g, '~');
    return value?.[key];
  }, contract);
}

function assertReferencesResolve(value) {
  if (!value || typeof value !== 'object') return;
  for (const [key, child] of Object.entries(value)) {
    if (key === '$ref') {
      assert.notEqual(resolveReference(child), undefined, `Unresolved OpenAPI reference: ${child}`);
    } else {
      assertReferencesResolve(child);
    }
  }
}

test('OpenAPI contract is valid JSON and references defined schemas and responses', () => {
  assert.equal(contract.openapi, '3.1.0');
  assertReferencesResolve(contract);
  assert.equal(
    contract.paths['/api/v1/catalog/games'].get.responses['200'].content['application/json'].schema.$ref,
    '#/components/schemas/GameListEnvelope'
  );
  assert.equal(
    contract.paths['/api/v1/anti-cheat/analyze'].post.requestBody.content['application/json'].schema.$ref,
    '#/components/schemas/MatchStats'
  );
});
