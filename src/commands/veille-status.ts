import type {
  PluginConfig,
  SourceType,
  Fetcher,
  PublishPlatform,
  Publisher,
} from '../types/index.js';
import { createStatusTool } from '../tools/status.js';
import { listWebhookSubscriptions } from '../saas/webhooks.js';
import { listApiKeys } from '../saas/api-keys.js';
import { getBridge } from '../saas/bridge-registry.js';
import { log } from '../utils/logger.js';

export interface VeilleStatusCommandDeps {
  config: PluginConfig;
  fetcherRegistry: Map<SourceType, Fetcher>;
  publisherRegistry: Map<PublishPlatform, Publisher>;
}

/**
 * Handler for the /veille-status command.
 *
 * Invokes the status tool logic and returns the formatted output for display.
 */
export function createVeilleStatusHandler(deps: VeilleStatusCommandDeps) {
  return async (): Promise<string> => {
    try {
      log.info('Running /veille-status command');

      const statusTool = createStatusTool({
        config: deps.config,
        fetcherRegistry: deps.fetcherRegistry,
        publisherRegistry: deps.publisherRegistry,
      });

      const result = await statusTool.execute();

      // Append additional integration status
      const tenantId = deps.config.tenantId;
      const integrationLines: string[] = [];

      try {
        const webhooks = await listWebhookSubscriptions(tenantId);
        integrationLines.push(`  Webhook subscriptions: ${webhooks.length}`);
      } catch {
        integrationLines.push(`  Webhook subscriptions: (unavailable)`);
      }

      try {
        const keys = await listApiKeys(tenantId);
        const activeKeys = keys.filter((k) => !k.expires_at || new Date(k.expires_at) > new Date());
        integrationLines.push(`  Active API keys: ${activeKeys.length}`);
      } catch {
        integrationLines.push(`  Active API keys: (unavailable)`);
      }

      const bridge = getBridge();
      integrationLines.push(`  SaaS bridge: ${bridge ? 'registered' : 'not registered'}`);

      const integrationSection = `\n--- Integration ---\n${integrationLines.join('\n')}`;

      return result + integrationSection;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      log.error('/veille-status command failed', msg);
      return `Error running veille-status: ${msg}`;
    }
  };
}
