import { Type } from '@sinclair/typebox';
import type { PluginConfig } from '../types/index.js';
import {
  createApiKey,
  listApiKeys,
  revokeApiKey,
} from '../saas/api-keys.js';
import { log } from '../utils/logger.js';

export interface ManageApiKeysDeps {
  config: PluginConfig;
}

export function createManageApiKeysTool(deps: ManageApiKeysDeps) {
  return {
    name: 'veille_manage_api_keys' as const,
    description: 'Manage API keys for SaaS integration authentication (create, list, or revoke API keys)',
    parameters: Type.Object({
      action: Type.Union([
        Type.Literal('create'),
        Type.Literal('list'),
        Type.Literal('revoke'),
      ], { description: 'Action to perform' }),
      label: Type.Optional(Type.String({ description: 'Human-readable label for the key (optional, for create)' })),
      scopes: Type.Optional(Type.Array(Type.String(), { description: 'Permission scopes for the key (optional, for create)' })),
      key_id: Type.Optional(Type.Number({ description: 'API key ID (required for revoke)' })),
    }, { additionalProperties: false }),
    execute: async (params: {
      action: 'create' | 'list' | 'revoke';
      label?: string;
      scopes?: string[];
      key_id?: number;
    }): Promise<string> => {
      try {
        const tenantId = deps.config.tenantId;

        switch (params.action) {
          case 'create': {
            const result = await createApiKey(tenantId, params.label, params.scopes);

            log.info(`API key created: [${result.record.id}] ${result.record.label ?? '(no label)'}`);

            return [
              'API key created successfully.',
              `  ID: ${result.record.id}`,
              `  Label: ${result.record.label ?? '(none)'}`,
              `  Scopes: ${result.record.scopes.length > 0 ? result.record.scopes.join(', ') : '(all)'}`,
              `  Key: ${result.key}`,
              '',
              'IMPORTANT: Save this key now. It cannot be retrieved again.',
            ].join('\n');
          }

          case 'list': {
            const keys = await listApiKeys(tenantId);

            if (keys.length === 0) {
              return 'No API keys found for this tenant.';
            }

            const lines = keys.map((k) => {
              const expiry = k.expires_at ? `expires ${k.expires_at}` : 'no expiry';
              const lastUsed = k.last_used_at ? `last used ${k.last_used_at}` : 'never used';
              return [
                `[${k.id}] ${k.label ?? '(no label)'}`,
                `     Scopes: ${k.scopes.length > 0 ? k.scopes.join(', ') : '(all)'}`,
                `     ${expiry} | ${lastUsed}`,
                `     Created: ${k.created_at}`,
              ].join('\n');
            });

            return `Found ${keys.length} API key(s):\n\n${lines.join('\n\n')}`;
          }

          case 'revoke': {
            if (params.key_id === undefined) return 'Error: key_id is required for the revoke action.';

            await revokeApiKey(params.key_id);
            log.info(`API key revoked: ${params.key_id}`);
            return `API key ${params.key_id} has been revoked and deleted.`;
          }

          default:
            return `Unknown action: ${params.action}. Use create, list, or revoke.`;
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        log.error('veille_manage_api_keys failed', msg);
        return `Error managing API keys: ${msg}`;
      }
    },
  };
}
