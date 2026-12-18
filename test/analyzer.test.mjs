import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeMatch, validateMatchStats } from '../src/analyzer.mjs';

const ordinaryMatch = {
  matchDurationSeconds: 900,
  shotsFired: 40,
  hits: 20,
  headshots: 5,
  actionsPerSecond: 4
};

test('ordinary match stats do not trigger strong signals', () => {
  assert.deepEqual(analyzeMatch(ordinaryMatch), {
    score: 0,
    status: 'no_strong_signal',
    indicators: [],
    disclaimer: 'Signal indicatif uniquement : vérifiez le contexte et les données avant toute décision.'
  });
});

test('multiple signals are combined and recommend a human review', () => {
  const result = analyzeMatch({
    ...ordinaryMatch,
    shotsFired: 30,
    hits: 28,
    headshots: 25,
    actionsPerSecond: 16
  });

  assert.equal(result.score, 100);
  assert.equal(result.status, 'review_recommended');
  assert.equal(result.indicators.length, 3);
});

test('rejects inconsistent or out-of-range match stats', () => {
  assert.equal(validateMatchStats({ ...ordinaryMatch, hits: 41 }), '"hits" ne peut pas dépasser "shotsFired".');
  assert.match(validateMatchStats({ ...ordinaryMatch, actionsPerSecond: 101 }), /actionsPerSecond/);
  assert.match(validateMatchStats({ ...ordinaryMatch, playerName: 'unexpected' }), /champ accepté/);
  assert.match(validateMatchStats(null), /objet/);
});
