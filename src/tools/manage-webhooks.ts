import { Type } from '@sinclair/typebox';
import type { PluginConfig } from '../types/index.js';
import type { BridgeEvent } from '../saas/types.js';
import {
  createWebhookSubscription,
  listWebhookSubscriptions,
  deleteWebhookSubscription,
} from '../saas/webhooks.js';
import { log } from '../utils/logger.js';

export interface ManageWebhooksDeps {
  config: PluginConfig;
}

const bridgeEventSchema = Type.Union([
  Type.Literal('source.created'),
  Type.Literal('source.updated'),
  Type.Literal('source.deleted'),
  Type.Literal('items.fetched'),
  Type.Literal('digest.generated'),
  Type.Literal('content.transformed'),
  Type.Literal('content.published'),
  Type.Literal('tenant.created'),
], { description: 'Bridge event type' });

export function createManageWebhooksTool(deps: ManageWebhooksDeps) {
  return {
    name: 'veille_manage_webhooks' as const,
    description: 'Manage webhook subscriptions for SaaS integration events (add, list, or remove webhooks)',
    parameters: Type.Object({
      action: Type.Union([
        Type.Literal('add'),
        Type.Literal('list'),
        Type.Literal('remove'),
      ], { description: 'Action to perform' }),
      url: Type.Optional(Type.String({ description: 'Webhook URL (required for add)' })),
      events: Type.Optional(Type.Array(bridgeEventSchema, { description: 'Events to subscribe to (required for add)' })),
      secret: Type.Optional(Type.String({ description: 'Shared secret for HMAC signature verification (optional, for add)' })),
      webhook_id: Type.Optional(Type.Number({ description: 'Webhook subscription ID (required for remove)' })),
    }, { additionalProperties: false }),
    execute: async (params: {
      action: 'add' | 'list' | 'remove';
      url?: string;
      events?: BridgeEvent[];
      secret?: string;
      webhook_id?: number;
    }): Promise<string> => {
      try {
        const tenantId = deps.config.tenantId;

        switch (params.action) {
          case 'add': {
            if (!params.url) return 'Error: url is required for the add action.';
            if (!params.events?.length) return 'Error: events is required for the add action (provide at least one event type).';

            const sub = await createWebhookSubscription({
              tenant_id: tenantId,
              url: params.url,
              events: params.events,
              secret: params.secret,
            });

            log.info(`Webhook subscription added: [${sub.id}] ${sub.url}`);

            return [
              'Webhook subscription added successfully.',
              `  ID: ${sub.id}`,
              `  URL: ${sub.url}`,
              `  Events: ${sub.events.join(', ')}`,
              `  Secret: ${sub.secret ? '(set)' : '(none)'}`,
              `  Enabled: ${sub.enabled}`,
            ].join('\n');
          }

          case 'list': {
            const subs = await listWebhookSubscriptions(tenantId);

            if (subs.length === 0) {
              return 'No webhook subscriptions found for this tenant.';
            }

            const lines = subs.map((s) => {
              const status = s.enabled ? 'enabled' : 'disabled';
              return [
                `[${s.id}] ${s.url}`,
                `     Events: ${s.events.join(', ')}`,
                `     Status: ${status} | Created: ${s.created_at}`,
              ].join('\n');
            });

            return `Found ${subs.length} webhook subscription(s):\n\n${lines.join('\n\n')}`;
          }

          case 'remove': {
            if (params.webhook_id === undefined) return 'Error: webhook_id is required for the remove action.';

            await deleteWebhookSubscription(params.webhook_id);
            log.info(`Webhook subscription deleted: ${params.webhook_id}`);
            return `Webhook subscription ${params.webhook_id} has been removed.`;
          }

          default:
            return `Unknown action: ${params.action}. Use add, list, or remove.`;
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        log.error('veille_manage_webhooks failed', msg);
        return `Error managing webhooks: ${msg}`;
      }
    },
  };
}
