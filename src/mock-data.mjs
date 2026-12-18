export const SIMULATION_META = Object.freeze({
  mode: 'simulation',
  dataSource: 'synthetic',
  official: false,
  notice: 'Données fictives de démonstration ; aucune connexion à Epic Games.'
});

export const games = [
  { id: 'demo-fortnite', name: 'Fortnite', genre: 'battle-royale', platforms: ['PC', 'Console'] },
  { id: 'demo-rocket-league', name: 'Rocket League', genre: 'sports', platforms: ['PC', 'Console'] },
  { id: 'demo-fall-guys', name: 'Fall Guys', genre: 'party', platforms: ['PC', 'Console'] }
];

export const players = Array.from({ length: 8 }, (_, index) => {
  const number = index + 1;
  const matchesPlayed = 42 + number * 13;
  const wins = 4 + number * 2;
  return {
    id: `demo-player-${String(number).padStart(3, '0')}`,
    displayName: `DemoPlayer ${String(number).padStart(3, '0')}`,
    gameId: games[index % games.length].id,
    region: ['EU', 'NA', 'OCE', 'ASIA'][index % 4],
    platform: index % 2 === 0 ? 'PC' : 'Console',
    stats: {
      matchesPlayed,
      wins,
      winRate: Number((wins / matchesPlayed).toFixed(3)),
      points: 850 + number * 275
    }
  };
});

export const matches = Array.from({ length: 24 }, (_, index) => {
  const player = players[index % players.length];
  const number = index + 1;
  return {
    id: `demo-match-${String(number).padStart(3, '0')}`,
    playerId: player.id,
    gameId: player.gameId,
    playedAt: new Date(Date.UTC(2026, 0, 1 + number)).toISOString(),
    durationSeconds: 480 + (number % 8) * 90,
    outcome: number % 5 === 0 ? 'victory' : 'eliminated',
    placement: number % 5 === 0 ? 1 : (number % 40) + 2,
    eliminations: (number * 3) % 12,
    stats: {
      shotsFired: 20 + number * 2,
      hits: 8 + (number % 10),
      headshots: number % 5,
      actionsPerSecond: 2 + (number % 8)
    }
  };
});

export function getPlayer(playerId) {
  return players.find((player) => player.id === playerId);
}

export function getMatch(matchId) {
  return matches.find((match) => match.id === matchId);
}

export function getPlayerStats(playerId) {
  const player = getPlayer(playerId);
  if (!player) return undefined;

  const playerMatches = matches.filter((match) => match.playerId === playerId);
  return {
    playerId,
    career: player.stats,
    recentMatches: playerMatches.length,
    recentEliminations: playerMatches.reduce((total, match) => total + match.eliminations, 0),
    averageEliminations: Number(
      (playerMatches.reduce((total, match) => total + match.eliminations, 0) /
        Math.max(playerMatches.length, 1)).toFixed(2)
    )
  };
}

export function getRankings(gameId) {
  return players
    .filter((player) => !gameId || player.gameId === gameId)
    .slice()
    .sort((left, right) => right.stats.points - left.stats.points)
    .map((player, index) => ({
      rank: index + 1,
      playerId: player.id,
      displayName: player.displayName,
      points: player.stats.points,
      gameId: player.gameId
    }));
}
