export async function createProvider() {
  const metadata = {
    mode: 'internal',
    dataSource: 'test-fixture',
    official: false,
    notice: 'Internal provider test fixture.'
  };
  return {
    async getMetadata() { return metadata; },
    async getCatalog() { return [{ id: 'internal-fixture-game' }]; },
    async listPlayers() { return { items: [], total: 0 }; },
    async getPlayer() { return undefined; },
    async getPlayerStats() { return undefined; },
    async listMatches() { return { items: [], total: 0 }; },
    async getMatch() { return undefined; },
    async listRankings() { return { items: [], total: 0 }; },
    async listAnalysisRules() { return []; },
    async analyzeMatch() {
      return {
        score: 0,
        status: 'no_strong_signal',
        indicators: [],
        disclaimer: 'Test fixture only.'
      };
    }
  };
}
