const RULES = [
  {
    id: 'exceptional-accuracy',
    description: 'Précision inhabituellement élevée sur un échantillon suffisant.',
    weight: 35,
    matches: ({ shotsFired, hits }) => shotsFired >= 25 && hits / shotsFired >= 0.9
  },
  {
    id: 'exceptional-headshot-rate',
    description: 'Proportion de tirs à la tête inhabituellement élevée.',
    weight: 30,
    matches: ({ hits, headshots }) => hits >= 10 && headshots / hits >= 0.85
  },
  {
    id: 'exceptional-action-rate',
    description: 'Fréquence d’actions inhabituellement élevée.',
    weight: 40,
    matches: ({ actionsPerSecond }) => actionsPerSecond >= 15
  }
];

export function validateMatchStats(stats) {
  if (!stats || typeof stats !== 'object' || Array.isArray(stats)) {
    return 'Le corps JSON doit être un objet.';
  }

  const limits = {
    matchDurationSeconds: [1, 7200],
    shotsFired: [0, 5000],
    hits: [0, 5000],
    headshots: [0, 5000],
    actionsPerSecond: [0, 100]
  };

  const unknownField = Object.keys(stats).find((field) => !Object.hasOwn(limits, field));
  if (unknownField) {
    return `"${unknownField}" n'est pas un champ accepté.`;
  }

  for (const [field, [min, max]] of Object.entries(limits)) {
    const value = stats[field];
    if (!Number.isInteger(value) || value < min || value > max) {
      return `"${field}" doit être un entier entre ${min} et ${max}.`;
    }
  }

  if (stats.hits > stats.shotsFired) {
    return '"hits" ne peut pas dépasser "shotsFired".';
  }
  if (stats.headshots > stats.hits) {
    return '"headshots" ne peut pas dépasser "hits".';
  }

  return null;
}

export function analyzeMatch(stats) {
  const matchedRules = RULES.filter((rule) => rule.matches(stats));
  const score = Math.min(100, matchedRules.reduce((total, rule) => total + rule.weight, 0));

  return {
    score,
    status: score >= 40 ? 'review_recommended' : 'no_strong_signal',
    indicators: matchedRules.map(({ id, description }) => ({ id, description })),
    disclaimer: 'Signal indicatif uniquement : vérifiez le contexte et les données avant toute décision.'
  };
}

export function listRules() {
  return RULES.map(({ id, description, weight }) => ({ id, description, weight }));
}
