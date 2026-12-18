# Internal provider integration

The service is provider-neutral. Its built-in provider is synthetic and for local development only. No Epic Games URL, credential flow, client library, or private API is assumed here.

## Select a provider

The default mode is `simulation`. Internal mode requires **both** a trusted provider module and an authorization module; startup fails closed if either is missing:

```powershell
$env:DATA_PROVIDER = "internal"
$env:INTERNAL_PROVIDER_MODULE = "C:\path\to\approved-provider.mjs"
$env:INTERNAL_AUTH_MODULE = "C:\path\to\approved-auth.mjs"
npm start
```

Module paths are resolved from the process working directory. Keep these modules in an approved, access-controlled deployment location. Do not commit credentials or tokens; the provider should obtain credentials from the deployment's approved secret manager and use only documented, authorized service interfaces.

## Provider contract

The provider module must export `createProvider()`. It returns an object implementing every method below. Provider operations may be asynchronous.

| Method | Expected result |
|---|---|
| `getMetadata()` | `{ mode, dataSource, official, notice, serviceName? }` |
| `getCatalog()` | `[{ id, name, genre, platforms: string[] }]` |
| `listPlayers({ limit, offset })` | `{ items: Player[], total }` |
| `getPlayer(playerId)` | `Player` or `undefined` |
| `getPlayerStats(playerId)` | `{ playerId, career, recentMatches, recentEliminations, averageEliminations }` or `undefined` |
| `listMatches({ limit, offset, playerId?, gameId? })` | `{ items: Match[], total }`, newest first |
| `getMatch(matchId)` | `Match` or `undefined` |
| `listRankings({ limit, offset, gameId? })` | `{ items: Ranking[], total }` |
| `listAnalysisRules()` | Array of `{ id, description, weight }` |
| `analyzeMatch(stats)` | `{ score, status, indicators, disclaimer }` |

`Player`, `Match`, `Ranking`, aggregate-stat, and analysis field definitions are specified in the OpenAPI schemas. Player records contain `id`, `displayName`, `gameId`, `region`, `platform`, and `stats: { matchesPlayed, wins, winRate, points }`. Match records contain `id`, `playerId`, `gameId`, `playedAt`, `durationSeconds`, `outcome`, `placement`, `eliminations`, and `stats`. Keep the DTOs stable or version the HTTP contract before changing them.

Use the response envelopes and analysis schema in [`../public/openapi.json`](../public/openapi.json) as the stable HTTP contract. Normalize upstream data inside the provider; never expose upstream credentials, raw account tokens, or fields the application does not need. Keep player identifiers pseudonymous where possible.

The provider's `official` metadata is displayed in the web console. Set it to `true` only after the deployment owner has verified the provider's source and authorization. Metadata is an operator assertion, not a verification performed by this project.

## Authorization contract

The authorization module must export `authorizeRequest(request)` and return `true` only for an authenticated and authorized request. All `/api/v1/*` routes, including the analysis route, invoke this hook. The health endpoint exposes only process liveness. The static web shell does not contain credentials; deploy it behind the same approved SSO/gateway as the API.

Implement this hook using the organization's established identity middleware or a verified gateway integration. Do not trust an unsigned user-name header, accept a client-supplied role, embed a service token in `public/app.js`, or create a substitute login system for production. The hook is an integration point, not an authentication implementation.

The modules under [`../fixtures/`](../fixtures/) are test fixtures only. In particular, the fixture authorization module accepts a deliberately public test header and must never be used in a deployed environment.

## Rollout checklist

- Confirm data ownership, purpose limitation, player notice/consent, and retention with the relevant internal teams.
- Use approved upstream APIs and service credentials managed outside this repository.
- Require the production SSO/gateway module and provider module; never run the simulation provider against production data.
- Review pagination, rate limits, audit logging, access scopes, and incident handling with the service owner.
- Calibrate and validate anti-cheat rules against authorized, representative data. Results are advisory and must not trigger automatic sanctions.
- Validate the OpenAPI contract and threat model before exposing the service beyond the local development host.
