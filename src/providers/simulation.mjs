import {
  games,
  getMatch,
  getPlayer,
  getPlayerStats,
  getRankings,
  matches,
  players,
  SIMULATION_META
} from '../mock-data.mjs';
import { analyzeMatch, listRules } from '../analyzer.mjs';

export function createSimulationProvider() {
  return {
    async getMetadata() {
      return SIMULATION_META;
    },
    async getCatalog() {
      return games;
    },
    async listPlayers({ limit, offset }) {
      return { items: players.slice(offset, offset + limit), total: players.length };
    },
    async getPlayer(playerId) {
      return getPlayer(playerId);
    },
    async getPlayerStats(playerId) {
      return getPlayerStats(playerId);
    },
    async listMatches({ limit, offset, playerId, gameId }) {
      const filtered = matches
        .filter((match) =>
          (!playerId || match.playerId === playerId) && (!gameId || match.gameId === gameId)
        )
        .slice()
        .sort((left, right) => right.playedAt.localeCompare(left.playedAt));
      return { items: filtered.slice(offset, offset + limit), total: filtered.length };
    },
    async getMatch(matchId) {
      return getMatch(matchId);
    },
    async listRankings({ limit, offset, gameId }) {
      const ranking = getRankings(gameId);
      return { items: ranking.slice(offset, offset + limit), total: ranking.length };
    },
    async listAnalysisRules() {
      return listRules();
    },
    async analyzeMatch(stats) {
      return analyzeMatch(stats);
    }
  };
}
