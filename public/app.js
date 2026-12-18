const app = document.querySelector('#app');
const viewNames = {
  overview: 'Vue générale',
  players: 'Joueurs',
  matches: 'Matchs',
  rankings: 'Classements',
  analysis: 'Analyse fair-play',
  api: 'Explorateur API'
};

const demoEndpoints = [
  { method: 'GET', path: '/api/v1', description: 'Présentation et index des routes.' },
  { method: 'GET', path: '/api/v1/catalog/games', description: 'Catalogue d’exemple.' },
  { method: 'GET', path: '/api/v1/players?limit=5', description: 'Profils fictifs paginés.' },
  { method: 'GET', path: '/api/v1/players/demo-player-001', description: 'Détail d’un profil de démonstration.' },
  { method: 'GET', path: '/api/v1/players/demo-player-001/stats', description: 'Statistiques agrégées fictives.' },
  { method: 'GET', path: '/api/v1/matches?limit=5', description: 'Matchs simulés.' },
  { method: 'GET', path: '/api/v1/matches/demo-match-001', description: 'Détail d’un match simulé.' },
  { method: 'GET', path: '/api/v1/rankings?limit=5', description: 'Classement synthétique.' },
  { method: 'GET', path: '/api/v1/anti-cheat/rules', description: 'Règles heuristiques de démonstration.' }
];

let activeView = 'overview';
let serviceMeta = {
  mode: 'unconfigured',
  dataSource: 'unknown',
  official: false,
  notice: 'L’origine et l’autorisation des données sont déterminées par le fournisseur configuré.'
};

function isSimulation() {
  return serviceMeta.mode === 'simulation';
}

function applyServiceMetadata(metadata) {
  serviceMeta = metadata;
  const badgeText = isSimulation()
    ? 'SIMULATION · DONNÉES FICTIVES'
    : metadata.official
      ? 'SOURCE VALIDÉE PAR L’OPÉRATEUR'
      : 'SOURCE À VÉRIFIER';
  document.querySelector('#environment-badge').lastChild.textContent = badgeText;
  document.querySelector('#environment-notice-text').textContent = metadata.notice;
  document.querySelector('#environment-footer').textContent = isSimulation()
    ? 'SIMULATION · 2026'
    : `FOURNISSEUR · ${metadata.dataSource.toUpperCase()}`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

async function api(path, options) {
  const response = await fetch(path, options);
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || `Erreur HTTP ${response.status}`);
  return body;
}

function pageHeading(title, subtitle, action = '') {
  return `<div class="page-heading"><div><div class="eyebrow">FAIR PLAY · CONSOLE API</div><h1>${title}</h1><p>${subtitle}</p></div>${action}</div>`;
}

function metric(title, value, caption, symbol) {
  return `<article class="metric-card"><div class="metric-top"><span>${escapeHtml(title)}</span><span class="metric-icon">${escapeHtml(symbol)}</span></div><div class="metric-value">${escapeHtml(value)}</div><div class="metric-caption">${escapeHtml(caption)}</div></article>`;
}

function panelHeader(title, subtitle, action = '') {
  return `<div class="panel-header"><div><div class="panel-title">${title}</div><div class="panel-subtitle">${subtitle}</div></div>${action}</div>`;
}

function playerCell(player) {
  const initials = escapeHtml(player.displayName.slice(-3));
  return `<div class="player-cell"><span class="mini-avatar">${initials}</span>${escapeHtml(player.displayName)}</div>`;
}

function playerRows(players) {
  return players.map((player) => `<tr>
    <td>${playerCell(player)}</td>
    <td><span class="tag blue">${escapeHtml(player.region)}</span></td>
    <td>${escapeHtml(player.platform)}</td>
    <td>${escapeHtml(player.stats.matchesPlayed)}</td>
    <td>${escapeHtml(player.stats.wins)}</td>
    <td>${escapeHtml(player.stats.points.toLocaleString('fr-FR'))}</td>
  </tr>`).join('');
}

function matchRows(matches, players, games) {
  const playerMap = new Map(players.map((player) => [player.id, player]));
  const gameMap = new Map(games.map((game) => [game.id, game]));
  return matches.map((match) => {
    const player = playerMap.get(match.playerId);
    const game = gameMap.get(match.gameId);
    const outcomeClass = match.outcome === 'victory' ? 'good' : '';
    return `<tr>
      <td><code>${escapeHtml(match.id)}</code></td>
      <td>${player ? playerCell(player) : escapeHtml(match.playerId)}</td>
      <td>${escapeHtml(game?.name || match.gameId)}</td>
      <td><span class="tag ${outcomeClass}">${match.outcome === 'victory' ? 'Victoire' : 'Terminé'}</span></td>
      <td>${escapeHtml(match.placement)}</td>
      <td>${escapeHtml(match.eliminations)}</td>
      <td>${escapeHtml(Math.floor(match.durationSeconds / 60))} min</td>
    </tr>`;
  }).join('');
}

function rankingRows(rankings) {
  return rankings.map((entry) => `<div class="rank-row">
    <span class="rank-number">#${escapeHtml(entry.rank)}</span>
    <span class="mini-avatar">${escapeHtml(entry.displayName.slice(-3))}</span>
    <div class="rank-info"><strong>${escapeHtml(entry.displayName)}</strong><small>${escapeHtml(entry.gameId)}</small></div>
    <span class="rank-points">${escapeHtml(entry.points.toLocaleString('fr-FR'))} pts</span>
  </div>`).join('');
}

function tablePanel(title, subtitle, headers, body, emptyMessage = 'Aucune donnée à afficher.') {
  const content = body || `<tr><td colspan="${headers.length}"><div class="empty-state">${emptyMessage}</div></td></tr>`;
  return `<section class="panel table-panel">${panelHeader(title, subtitle)}<div class="table-wrap"><table><thead><tr>${headers.map((header) => `<th>${header}</th>`).join('')}</tr></thead><tbody>${content}</tbody></table></div></section>`;
}

function renderError(error) {
  app.innerHTML = `${pageHeading('Console indisponible', 'Impossible de charger les données du fournisseur configuré.') }<div class="panel error-state">${escapeHtml(error.message)}<br><br><button class="button" id="retry">Réessayer</button></div>`;
  document.querySelector('#retry').addEventListener('click', render);
}

async function renderOverview() {
  const [gamesResponse, playersResponse, matchesResponse, rankingsResponse] = await Promise.all([
    api('/api/v1/catalog/games'),
    api('/api/v1/players?limit=50'),
    api('/api/v1/matches?limit=50'),
    api('/api/v1/rankings?limit=5')
  ]);
  const games = gamesResponse.data;
  const players = playersResponse.data;
  const matches = matchesResponse.data;
  const victories = matches.filter((match) => match.outcome === 'victory').length;
  const recentMatches = matches.slice(0, 5);
  const gameCards = games.map((game, index) => `<article class="game-card">
    <span class="game-symbol">${['F', 'R', 'G'][index % 3]}</span>
    <span><strong>${escapeHtml(game.name)}</strong><small>${escapeHtml(game.genre)} · ${isSimulation() ? 'données simulées' : 'catalogue fournisseur'}</small></span>
    <span class="tag">${game.platforms.length} plateformes</span>
  </article>`).join('');
  const recentAction = '<button class="text-button" data-navigate="matches">Tous les matchs →</button>';

  app.innerHTML = `${pageHeading('Vue générale', isSimulation() ? 'Un aperçu des données générées pour cette démonstration.' : 'Un aperçu des données du fournisseur configuré.', '<button class="button" data-navigate="api">↗ Explorer l’API</button>')}
    <div class="metric-grid">
      ${metric(isSimulation() ? 'JEUX DE DÉMO' : 'JEUX', games.length, isSimulation() ? 'Catalogue synthétique' : 'Catalogue fournisseur', '◈')}
      ${metric(isSimulation() ? 'PROFILS FICTIFS' : 'PROFILS', playersResponse.pagination.total, isSimulation() ? 'Aucun compte réel' : 'Fournisseur configuré', '◎')}
      ${metric(isSimulation() ? 'MATCHS SIMULÉS' : 'MATCHS', matchesResponse.pagination.total, isSimulation() ? 'Historique de démonstration' : 'Données du fournisseur', '▤')}
      ${metric(isSimulation() ? 'VICTOIRES (DÉMO)' : 'VICTOIRES CHARGÉES', victories, isSimulation() ? 'Résultats inventés' : `Sur ${matches.length} matchs chargés`, '↗')}
    </div>
    <div class="game-grid">${gameCards}</div>
    <div class="dashboard-grid">
      <section class="panel">${panelHeader('Activité récente', isSimulation() ? 'Résultats synthétiques · matchs les plus récents' : 'Matchs les plus récents du fournisseur', recentAction)}
        <div class="table-wrap"><table><thead><tr><th>Identifiant</th><th>Profil</th><th>Jeu</th><th>Résultat</th><th>Place</th><th>Élim.</th><th>Durée</th></tr></thead>
        <tbody>${matchRows(recentMatches, players, games)}</tbody></table></div>
      </section>
      <section class="panel">${panelHeader(isSimulation() ? 'Classement démo' : 'Classement', isSimulation() ? 'Points générés localement' : 'Points du fournisseur', '<button class="text-button" data-navigate="rankings">Voir tout →</button>')}
        <div class="rank-list">${rankingRows(rankingsResponse.data)}</div>
      </section>
    </div>`;
  bindNavigation();
}

async function renderPlayers() {
  const response = await api('/api/v1/players?limit=50');
  app.innerHTML = `${pageHeading(isSimulation() ? 'Joueurs de démonstration' : 'Joueurs', isSimulation() ? 'Profils et statistiques entièrement synthétiques.' : 'Profils et statistiques fournis par la source configurée.')}
    <div class="toolbar"><input class="search-control" id="player-search" type="search" placeholder="Rechercher un profil…"><span class="toolbar-spacer"></span><span class="tag">${isSimulation() ? 'Données fictives' : 'Source fournisseur'} · ${response.pagination.total} profils</span></div>
    <div id="players-table">${tablePanel('Tous les profils', isSimulation() ? 'Aucun compte réel ou identifiant Epic.' : 'Données fournies par le provider configuré.', ['Profil', 'Région', 'Plateforme', 'Matchs', 'Victoires', 'Points'], playerRows(response.data))}</div>`;
  const search = document.querySelector('#player-search');
  search.addEventListener('input', () => {
    const filtered = response.data.filter((player) =>
      `${player.displayName} ${player.id} ${player.region}`.toLowerCase().includes(search.value.toLowerCase())
    );
    document.querySelector('#players-table').innerHTML = tablePanel(
      'Tous les profils',
      `${filtered.length} profil(s) affiché(s)`,
      ['Profil', 'Région', 'Plateforme', 'Matchs', 'Victoires', 'Points'],
      playerRows(filtered),
      'Aucun profil ne correspond à la recherche.'
    );
  });
}

async function renderMatches() {
  const [matchesResponse, playersResponse, gamesResponse] = await Promise.all([
    api('/api/v1/matches?limit=50'),
    api('/api/v1/players?limit=50'),
    api('/api/v1/catalog/games')
  ]);
  const options = gamesResponse.data.map((game) => `<option value="${escapeHtml(game.id)}">${escapeHtml(game.name)}</option>`).join('');
  app.innerHTML = `${pageHeading('Historique des matchs', isSimulation() ? 'Résultats générés pour illustrer les endpoints de match.' : 'Matchs renvoyés par le fournisseur configuré.')}
    <div class="toolbar"><select class="select-control" id="game-filter"><option value="">Tous les jeux</option>${options}</select><span class="tag">${matchesResponse.pagination.total} matchs · ${isSimulation() ? 'simulation' : 'fournisseur'}</span></div>
    <div id="matches-table">${tablePanel(isSimulation() ? 'Matchs simulés' : 'Matchs du fournisseur', isSimulation() ? 'Filtre local · aucun résultat réel' : 'Filtre local sur les données du fournisseur', ['Identifiant', 'Profil', 'Jeu', 'État', 'Place', 'Élim.', 'Durée'], matchRows(matchesResponse.data, playersResponse.data, gamesResponse.data))}</div>`;
  document.querySelector('#game-filter').addEventListener('change', (event) => {
    const filtered = matchesResponse.data.filter((match) => !event.target.value || match.gameId === event.target.value);
    document.querySelector('#matches-table').innerHTML = tablePanel(
      isSimulation() ? 'Matchs simulés' : 'Matchs du fournisseur',
      `${filtered.length} match(s) affiché(s)`,
      ['Identifiant', 'Profil', 'Jeu', 'État', 'Place', 'Élim.', 'Durée'],
      matchRows(filtered, playersResponse.data, gamesResponse.data),
      'Aucun match pour ce jeu.'
    );
  });
}

async function renderRankings() {
  const [rankingResponse, gamesResponse] = await Promise.all([
    api('/api/v1/rankings?limit=50'),
    api('/api/v1/catalog/games')
  ]);
  const options = gamesResponse.data.map((game) => `<option value="${escapeHtml(game.id)}">${escapeHtml(game.name)}</option>`).join('');
  app.innerHTML = `${pageHeading('Classements', isSimulation() ? 'Points et positions générés uniquement pour la démo.' : 'Classement retourné par le fournisseur configuré.')}
    <div class="toolbar"><select class="select-control" id="ranking-game"><option value="">Tous les jeux</option>${options}</select><span class="tag">${isSimulation() ? 'Classement synthétique' : 'Données fournisseur'}</span></div>
    <div id="ranking-list" class="panel">${panelHeader('Classement général', isSimulation() ? 'Aucune donnée de compétition réelle.' : 'Classement du fournisseur configuré.') }<div class="rank-list">${rankingRows(rankingResponse.data)}</div></div>`;
  document.querySelector('#ranking-game').addEventListener('change', async (event) => {
    try {
      const query = event.target.value ? `?gameId=${encodeURIComponent(event.target.value)}&limit=50` : '?limit=50';
      const filtered = await api(`/api/v1/rankings${query}`);
      document.querySelector('#ranking-list').innerHTML = `${panelHeader('Classement général', `${filtered.data.length} profil(s) affiché(s).`)}<div class="rank-list">${rankingRows(filtered.data)}</div>`;
    } catch (error) {
      document.querySelector('#ranking-list').innerHTML = `<div class="error-state">${escapeHtml(error.message)}</div>`;
    }
  });
}

async function renderAnalysis() {
  const rulesResponse = await api('/api/v1/anti-cheat/rules');
  const fields = [
    ['matchDurationSeconds', 'Durée du match (s)', 900, 1, 7200],
    ['shotsFired', 'Tirs tentés', 40, 0, 5000],
    ['hits', 'Tirs touchés', 20, 0, 5000],
    ['headshots', 'Tirs à la tête', 5, 0, 5000],
    ['actionsPerSecond', 'Actions par seconde', 4, 0, 100]
  ];
  app.innerHTML = `${pageHeading('Analyse fair-play', isSimulation() ? 'Essayez les heuristiques avec des valeurs de démonstration.' : 'Envoyez des statistiques agrégées au fournisseur configuré.')}
    <div class="analysis-grid">
      <form class="panel form-panel" id="analysis-form">
        <h2>Statistiques de match</h2>
        <p>Les valeurs sont évaluées en mémoire et ne sont pas enregistrées.</p>
        <div class="field-grid">${fields.map(([name, label, value, min, max]) => `<div class="field"><label for="${name}">${label}</label><input id="${name}" name="${name}" type="number" min="${min}" max="${max}" step="1" value="${value}" required></div>`).join('')}</div>
        <div class="form-actions"><button class="button primary" type="submit">Lancer l’analyse</button><span class="form-hint">Résultat indicatif, pas une décision.</span></div>
      </form>
      <section class="panel result-panel" id="analysis-result">
        <h2>Résultat</h2><p>${isSimulation() ? 'Les règles de cette démo sont génériques et non validées pour un jeu.' : 'Le résultat dépend des règles déclarées par le fournisseur.'}</p>
        <div class="empty-state">Soumettez des statistiques pour afficher les indicateurs.</div>
        <div class="disclaimer">Règles actives : ${rulesResponse.data.map((rule) => escapeHtml(rule.id)).join(' · ')}. Une alerte n'est pas une preuve de triche.</div>
      </section>
    </div>`;
  document.querySelector('#analysis-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = event.currentTarget.querySelector('button[type="submit"]');
    const output = document.querySelector('#analysis-result');
    button.disabled = true;
    button.textContent = 'Analyse…';
    try {
      const body = Object.fromEntries(new FormData(event.currentTarget).entries());
      for (const key of Object.keys(body)) body[key] = Number(body[key]);
      const result = await api('/api/v1/anti-cheat/analyze', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body)
      });
      output.innerHTML = `<h2>Résultat</h2><p>${result.data.status === 'review_recommended' ? 'Vérification manuelle suggérée' : 'Aucun signal fort détecté'}</p>
        <div class="result-score"><strong>${escapeHtml(result.data.score)}</strong><span>/ 100 · score indicatif</span></div>
        ${result.data.indicators.length
          ? result.data.indicators.map((indicator) => `<div class="result-indicator"><strong>${escapeHtml(indicator.id)}</strong><br>${escapeHtml(indicator.description)}</div>`).join('')
          : '<div class="tag good">Aucun indicateur déclenché</div>'}
        <div class="disclaimer">${escapeHtml(result.data.disclaimer)} Aucune sanction n'est appliquée.</div>`;
    } catch (error) {
      output.innerHTML = `<h2>Erreur d’analyse</h2><div class="error-state">${escapeHtml(error.message)}</div>`;
    } finally {
      button.disabled = false;
      button.textContent = 'Lancer l’analyse';
    }
  });
}

async function renderApiExplorer() {
  const endpoints = isSimulation()
    ? demoEndpoints
    : demoEndpoints.filter((endpoint) => !endpoint.path.includes('demo-player-') && !endpoint.path.includes('demo-match-'));
  app.innerHTML = `${pageHeading('Explorateur API', 'Essayez les routes de lecture directement depuis le navigateur.', `<span class="tag ${isSimulation() ? 'warn' : 'blue'}">${isSimulation() ? 'DONNÉES SYNTHÉTIQUES' : 'CONTRAT OPENAPI · /openapi.json'}</span>`)}
    <div class="endpoint-list">${endpoints.map((endpoint, index) => `<article class="endpoint-card">
      <span class="method">${endpoint.method}</span>
      <span class="endpoint-info"><code>${escapeHtml(endpoint.path)}</code><small>${escapeHtml(endpoint.description)}</small></span>
      <button class="button" data-endpoint="${index}">Exécuter →</button>
    </article>`).join('')}</div>
    <pre class="response-box" id="api-response">Sélectionnez « Exécuter » pour inspecter une réponse JSON ${isSimulation() ? 'synthétique' : 'du fournisseur'}.</pre>`;
  document.querySelectorAll('[data-endpoint]').forEach((button) => {
    button.addEventListener('click', async () => {
      const endpoint = endpoints[Number(button.dataset.endpoint)];
      const output = document.querySelector('#api-response');
      output.textContent = 'Chargement…';
      try {
        const result = await api(endpoint.path);
        output.textContent = JSON.stringify(result, null, 2);
      } catch (error) {
        output.textContent = JSON.stringify({ error: error.message }, null, 2);
      }
    });
  });
}

async function render() {
  app.innerHTML = '<div class="loading-state"><span class="loader"></span>Chargement…</div>';
  try {
    const service = await api('/api/v1');
    applyServiceMetadata(service.meta);
    if (activeView === 'overview') await renderOverview();
    else if (activeView === 'players') await renderPlayers();
    else if (activeView === 'matches') await renderMatches();
    else if (activeView === 'rankings') await renderRankings();
    else if (activeView === 'analysis') await renderAnalysis();
    else await renderApiExplorer();
  } catch (error) {
    renderError(error);
  }
}

function bindNavigation() {
  document.querySelectorAll('[data-navigate]').forEach((button) => {
    button.addEventListener('click', () => navigate(button.dataset.navigate));
  });
}

function navigate(view) {
  if (!viewNames[view]) return;
  activeView = view;
  document.querySelectorAll('.nav-link').forEach((button) => {
    const selected = button.dataset.view === view;
    button.classList.toggle('active', selected);
    if (selected) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  document.querySelector('#breadcrumb-current').textContent = viewNames[view];
  render();
}

document.querySelectorAll('.nav-link').forEach((button) => {
  button.addEventListener('click', () => navigate(button.dataset.view));
});

api('/health')
  .then(() => { document.querySelector('#server-status').textContent = 'Disponible'; })
  .catch(() => { document.querySelector('#server-status').textContent = 'Indisponible'; });

render();
