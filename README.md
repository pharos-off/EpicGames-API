# Epic Games-API

API web provider-neutral pour un catalogue de jeux, des profils, des matchs, des classements et des signaux de fair-play.

> Par défaut, le projet utilise un fournisseur **de simulation** : il n'est pas connecté à Epic Games. Un fournisseur interne et un module d'autorisation peuvent être branchés par l'équipe de déploiement ; cette intégration n'est pas fournie ni présumée par le dépôt.

## Démarrage

Prérequis : Node.js 20 ou plus récent. Aucune dépendance à installer.

```bash
npm start
```

Le serveur écoute par défaut sur `http://127.0.0.1:3000`. Pour modifier l'adresse :

```powershell
$env:HOST = "127.0.0.1"
$env:PORT = "3000"
npm start
```

## Routes

Les réponses de données ont la forme `{ "meta": { ... }, "data": ... }`. En simulation, les métadonnées déclarent explicitement `mode: "simulation"`, `dataSource: "synthetic"` et `official: false`. Le contrat versionné est disponible dans [`public/openapi.json`](public/openapi.json).

## Console web

Lancez le serveur puis ouvrez [http://127.0.0.1:3000](http://127.0.0.1:3000). La console responsive comprend :

- un tableau de bord avec métriques, activité et classement ;
- les vues profils, matchs et classements avec recherche ou filtres ;
- un formulaire interactif d'analyse fair-play ;
- un explorateur qui exécute les routes GET et affiche leur réponse JSON ;
- des indicateurs de l'état du serveur et de la provenance configurée par le provider.

Les fichiers de l'interface se trouvent dans [`public/`](public/). L'interface et l'API sont servies par le même serveur local, sans dépendance de production, police externe ni stockage. En mode interne, protégez également le shell web derrière la passerelle d'identité du déploiement.

| Méthode | Route | Description |
|---|---|---|
| `GET` | `/health` | État du serveur |
| `GET` | `/openapi.json` | Contrat OpenAPI 3.1 |
| `GET` | `/api/v1` | Présentation et liste des routes |
| `GET` | `/api/v1/catalog/games` | Catalogue fourni par le provider |
| `GET` | `/api/v1/players` | Profils paginés |
| `GET` | `/api/v1/players/:playerId` | Profil |
| `GET` | `/api/v1/players/:playerId/stats` | Statistiques agrégées |
| `GET` | `/api/v1/matches` | Matchs filtrables par `playerId` ou `gameId` |
| `GET` | `/api/v1/matches/:matchId` | Détail d'un match |
| `GET` | `/api/v1/rankings` | Classement filtrable par `gameId` |
| `GET` | `/api/v1/anti-cheat/rules` | Règles déclarées par le provider |
| `POST` | `/api/v1/anti-cheat/analyze` | Analyse des statistiques fournies |
| `POST` | `/api/v1/analyze` | Alias conservé pour compatibilité |

Les listes acceptent `limit` (1 à 50, 20 par défaut) et `offset` (0 par défaut). Les filtres disponibles pour les matchs sont `playerId` et `gameId`.

### Exemple : récupérer le catalogue

```powershell
Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/v1/catalog/games"
```

Réponse (abrégée) :

```json
{
  "meta": {
    "mode": "simulation",
    "dataSource": "synthetic",
    "official": false,
    "notice": "Données fictives de démonstration ; aucune connexion à Epic Games."
  },
  "data": [
    {
      "id": "demo-fortnite",
      "name": "Fortnite",
      "genre": "battle-royale",
      "platforms": ["PC", "Console"]
    }
  ]
}
```

### Exemple : parcourir les profils et matchs

```powershell
Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/v1/players?limit=3&offset=0"
Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/v1/players/demo-player-001/stats"
Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/v1/matches?playerId=demo-player-001&limit=5"
Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/v1/rankings?gameId=demo-fortnite"
```

En mode simulation, les identifiants `demo-*`, noms `DemoPlayer *`, résultats et dates sont générés localement pour les besoins de l'exemple. Ils ne représentent pas des comptes, matchs, classements ou résultats réels.

### Exemple : analyse fair-play

`POST /api/v1/anti-cheat/analyze` accepte les statistiques agrégées suivantes, sous forme d'entiers :

```json
{
  "matchDurationSeconds": 900,
  "shotsFired": 40,
  "hits": 20,
  "headshots": 5,
  "actionsPerSecond": 4
}
```

Exemple PowerShell :

```powershell
$body = @{
  matchDurationSeconds = 900
  shotsFired = 40
  hits = 20
  headshots = 5
  actionsPerSecond = 4
} | ConvertTo-Json

Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/v1/anti-cheat/analyze" `
  -Method Post -ContentType "application/json" -Body $body
```

Les seuils heuristiques sont visibles dans [`src/analyzer.mjs`](src/analyzer.mjs). `review_recommended` suggère seulement une vérification humaine. **Un score n'est pas une preuve de triche et ne doit pas entraîner automatiquement une sanction.** Les seuils sont génériques et ne sont pas validés pour un jeu en particulier.

## Périmètre et confidentialité

- Le provider intégré ne se connecte pas à Epic Games et n'authentifie aucun compte Epic.
- Pas d'identifiants de compte réels, de télémétrie en arrière-plan ni de stockage des requêtes.
- Les données simulées sont générées localement ; les données envoyées pour l'analyse sont traitées en mémoire et ne sont pas journalisées par le projet.
- Les statistiques fournies par un client ne constituent pas une preuve fiable et peuvent être falsifiées.
- Une intégration réelle nécessiterait les interfaces et autorisations officielles applicables, ainsi qu'une politique documentée sur le consentement, la rétention et les droits des joueurs.

En mode simulation, le serveur écoute seulement sur `127.0.0.1` par défaut. N'exposez pas ce prototype tel quel sur Internet. Le mode interne exige un adaptateur de données **et** un hook d'autorisation configurés ; le hook est un point d'intégration et non un système SSO prêt à l'emploi.

## Préparer une intégration interne

L'API n'invente aucune URL privée Epic. Le déploiement peut fournir des modules Node.js approuvés qui relient le contrat normalisé aux systèmes autorisés et au middleware d'identité déjà adopté par l'organisation. En mode `internal`, le serveur refuse de démarrer si l'un des deux modules est absent.

```powershell
$env:DATA_PROVIDER = "internal"
$env:INTERNAL_PROVIDER_MODULE = "C:\path\to\approved-provider.mjs"
$env:INTERNAL_AUTH_MODULE = "C:\path\to\approved-auth.mjs"
npm start
```

Le provider exporte `createProvider()` et implémente les opérations catalogue, joueurs, matchs, classements, règles, analyse et métadonnées. Le module d'accès exporte `authorizeRequest(request)` ; il est appelé pour chaque route `/api/v1/*` et doit s'appuyer sur l'authentification vérifiée par l'infrastructure interne. Les identifiants de service appartiennent au gestionnaire de secrets du déploiement, jamais au code frontend.

Voir le [guide d'intégration interne](docs/INTEGRATION.md), le [contrat OpenAPI](public/openapi.json) et le [fichier d'exemple de configuration](.env.example). La métadonnée `official` est une déclaration fournie par le provider et n'est pas vérifiée par le projet.

`.env.example` est un aide-mémoire : Node.js ne charge pas automatiquement les fichiers `.env`. Les modules `fixtures/` servent uniquement aux tests et leur autorisation factice n'est pas sûre pour un déploiement.

## Tests

```bash
npm test
```

## Contribuer

Les contributions sont les bienvenues pour améliorer les routes et leurs validations, les tests, les exemples de données fictives et la documentation. Consultez [`CONTRIBUTING.md`](CONTRIBUTING.md). Les personnes contributrices doivent s'ajouter elles-mêmes à [`CONTRIBUTORS.md`](CONTRIBUTORS.md) ; aucune identité n'est inventée ou ajoutée sans accord.

## Licence

Aucune licence n'est encore définie. Demandez l'accord du mainteneur avant toute réutilisation ou redistribution.
