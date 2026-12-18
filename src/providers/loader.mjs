import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { createSimulationProvider } from './simulation.mjs';

const REQUIRED_PROVIDER_METHODS = [
  'getMetadata',
  'getCatalog',
  'listPlayers',
  'getPlayer',
  'getPlayerStats',
  'listMatches',
  'getMatch',
  'listRankings',
  'listAnalysisRules',
  'analyzeMatch'
];

function assertProvider(provider) {
  if (!provider || typeof provider !== 'object') {
    throw new Error('The configured provider must be an object.');
  }
  const missing = REQUIRED_PROVIDER_METHODS.filter((method) => typeof provider[method] !== 'function');
  if (missing.length) {
    throw new Error(`The configured provider is missing required methods: ${missing.join(', ')}.`);
  }
}

function assertMetadata(metadata) {
  if (!metadata || typeof metadata !== 'object' ||
    typeof metadata.mode !== 'string' ||
    typeof metadata.dataSource !== 'string' ||
    typeof metadata.official !== 'boolean' ||
    typeof metadata.notice !== 'string') {
    throw new Error('The configured provider must return valid service metadata.');
  }
}

export async function loadProvider(env = process.env) {
  const providerType = env.DATA_PROVIDER ?? 'simulation';

  if (providerType === 'simulation') {
    return {
      provider: createSimulationProvider(),
      async authorizeRequest() {
        return true;
      }
    };
  }

  if (providerType !== 'internal') {
    throw new Error('DATA_PROVIDER must be "simulation" or "internal".');
  }

  if (!env.INTERNAL_PROVIDER_MODULE || !env.INTERNAL_AUTH_MODULE) {
    throw new Error(
      'Internal mode requires INTERNAL_PROVIDER_MODULE and INTERNAL_AUTH_MODULE; protected mode will not start without both.'
    );
  }

  const providerModuleUrl = pathToFileURL(resolve(env.INTERNAL_PROVIDER_MODULE));
  const authModuleUrl = pathToFileURL(resolve(env.INTERNAL_AUTH_MODULE));
  const [providerModule, authModule] = await Promise.all([
    import(providerModuleUrl.href),
    import(authModuleUrl.href)
  ]);

  if (typeof providerModule.createProvider !== 'function') {
    throw new Error('The internal provider module must export createProvider().');
  }
  if (typeof authModule.authorizeRequest !== 'function') {
    throw new Error('The internal auth module must export authorizeRequest(request).');
  }

  const provider = await providerModule.createProvider();
  assertProvider(provider);
  assertMetadata(await provider.getMetadata());

  return {
    provider,
    authorizeRequest: authModule.authorizeRequest
  };
}
