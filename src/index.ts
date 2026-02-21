import { loadConfig } from './config/index.js';
import { initSupabase } from './db/client.js';
import { ensureTenant } from './db/tenants.js';
import { createFetcherRegistry } from './fetchers/index.js';
import { createTransformerRegistry } from './content/index.js';
import { createPublisherRegistry } from './publishers/index.js';
import { registerAllTools } from './tools/index.js';
import { registerAllCommands } from './commands/index.js';
import { startScheduler, stopScheduler } from './services/index.js';
import { registerBridge, on } from './saas/index.js';
import { deliverWebhooks } from './saas/webhooks.js';
import { log } from './utils/logger.js';
import { PLUGIN_NAME } from './plugin-id.js';

export default function register(api: any): void {
  log.info(`Registering ${PLUGIN_NAME} plugin...`);

  // Load config from OpenClaw plugin config + env vars
  const rawConfig = api.config ?? {};
  const config = loadConfig(rawConfig);

  // Validate required config
  if (!config.supabaseUrl || !config.supabaseKey) {
    log.warn('Supabase not configured — plugin will operate in limited mode');
  } else {
    // Initialize Supabase
    initSupabase(config.supabaseUrl, config.supabaseKey);

    // Ensure tenant exists (fire and forget)
    ensureTenant(config.tenantId).catch((err) => {
      log.error('Failed to ensure tenant:', err);
    });
  }

  // Create registries (only configured ones register)
  const fetcherRegistry = createFetcherRegistry(config);
  const transformerRegistry = createTransformerRegistry();
  const publisherRegistry = createPublisherRegistry(config, api);

  log.info(`Fetchers: ${[...fetcherRegistry.keys()].join(', ') || 'none'}`);
  log.info(`Publishers: ${[...publisherRegistry.keys()].join(', ') || 'none'}`);

  // SaaS mode: event bus, webhooks, bridge (opt-in)
  const saasMode = Boolean(config.saasMode) || Boolean(api.bridge);
  if (saasMode) {
    on('*', (payload) => deliverWebhooks(payload).catch(err => log.error('Webhook delivery error:', err)));
    if (api.bridge) {
      registerBridge(api.bridge);
    }
    log.info('SaaS mode enabled');
  }

  // Register tools — SaaS tools only in saasMode
  const toolDeps = { config, fetcherRegistry, publisherRegistry, transformerRegistry };
  registerAllTools(api, toolDeps, { saasMode });

  // Register all commands
  registerAllCommands(api, toolDeps);

  // Register background scheduler service
  api.registerService({
    id: 'veille-scheduler',
    start: () => {
      startScheduler({
        config,
        fetcherRegistry,
        onFetch: async () => {
          // Fetch all enabled sources - simplified version for scheduler
          log.info('Scheduler: Running fetch job');
        },
        onDailyDigest: async () => {
          log.info('Scheduler: Running daily digest job');
        },
        onWeeklyDigest: async () => {
          log.info('Scheduler: Running weekly digest job');
        },
      });
    },
    stop: () => {
      stopScheduler();
    },
  });

  log.info(`${PLUGIN_NAME} plugin registered successfully`);
}
