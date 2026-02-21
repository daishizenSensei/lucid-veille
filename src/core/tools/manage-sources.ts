import { Type } from '@sinclair/typebox';
import type { PluginConfig, SourceType } from '../types/index.js';
import {
  createSource,
  listSources,
  updateSource,
  deleteSource,
} from '../db/index.js';
import { emit } from '../saas/event-bus.js';
import { log } from '../utils/logger.js';

const sourceTypeSchema = Type.Union([
  Type.Literal('rss'),
  Type.Literal('twitter'),
  Type.Literal('reddit'),
  Type.Literal('hackernews'),
  Type.Literal('web'),
], { description: 'Type of source' });

export interface ManageSourcesDeps {
  config: PluginConfig;
}

export function createAddSourceTool(deps: ManageSourcesDeps) {
  return {
    name: 'veille_add_source' as const,
    description: 'Add a new content source to monitor (RSS feed, subreddit, Twitter search, Hacker News, or web page)',
    parameters: Type.Object({
      url: Type.String({ description: 'Source URL (RSS feed, subreddit, Twitter search, HN, or web page)' }),
      source_type: sourceTypeSchema,
      label: Type.Optional(Type.String({ description: 'Human-readable label' })),
      trust_score: Type.Optional(Type.Number({ minimum: 0, maximum: 100, description: 'Trust score 0-100 (default 50)' })),
      fetch_config: Type.Optional(Type.Record(Type.String(), Type.Unknown(), { description: 'Source-specific fetch configuration' })),
    }, { additionalProperties: false }),
    execute: async (params: {
      url: string;
      source_type: SourceType;
      label?: string;
      trust_score?: number;
      fetch_config?: Record<string, unknown>;
    }): Promise<string> => {
      try {
        const source = await createSource({
          tenant_id: deps.config.tenantId,
          url: params.url,
          source_type: params.source_type,
          label: params.label,
          trust_score: params.trust_score ?? 50,
          fetch_config: params.fetch_config,
        });

        log.info(`Source added: [${source.id}] ${source.url}`);

        await emit('source.created', deps.config.tenantId, { source }).catch(err =>
          log.error('Event emit error (source.created):', err),
        );

        return [
          `Source added successfully.`,
          `  ID: ${source.id}`,
          `  URL: ${source.url}`,
          `  Type: ${source.source_type}`,
          `  Label: ${source.label ?? '(none)'}`,
          `  Trust score: ${source.trust_score}`,
          `  Enabled: ${source.enabled}`,
        ].join('\n');
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        log.error('veille_add_source failed', msg);
        return `Error adding source: ${msg}`;
      }
    },
  };
}

export function createListSourcesTool(deps: ManageSourcesDeps) {
  return {
    name: 'veille_list_sources' as const,
    description: 'List all monitored content sources, optionally filtered by status or type',
    parameters: Type.Object({
      enabled_only: Type.Optional(Type.Boolean({ description: 'Only show enabled sources' })),
      source_type: Type.Optional(sourceTypeSchema),
    }, { additionalProperties: false }),
    execute: async (params: {
      enabled_only?: boolean;
      source_type?: SourceType;
    }): Promise<string> => {
      try {
        const sources = await listSources(deps.config.tenantId, {
          enabledOnly: params.enabled_only,
          sourceType: params.source_type,
        });

        if (sources.length === 0) {
          return 'No sources found matching the given filters.';
        }

        const lines = sources.map((s) => {
          const status = s.enabled ? 'enabled' : 'disabled';
          const lastFetch = s.last_fetched_at
            ? `last fetched ${s.last_fetched_at}`
            : 'never fetched';
          const error = s.last_error ? ` | error: ${s.last_error}` : '';
          return [
            `[${s.id}] ${s.source_type} — ${s.url}`,
            `     Label: ${s.label ?? '(none)'} | Trust: ${s.trust_score} | ${status}`,
            `     ${lastFetch}${error}`,
          ].join('\n');
        });

        return `Found ${sources.length} source(s):\n\n${lines.join('\n\n')}`;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        log.error('veille_list_sources failed', msg);
        return `Error listing sources: ${msg}`;
      }
    },
  };
}

export function createUpdateSourceTool(deps: ManageSourcesDeps) {
  return {
    name: 'veille_update_source' as const,
    description: 'Update an existing content source (enable/disable, change trust score, label, or fetch config)',
    parameters: Type.Object({
      id: Type.Number({ description: 'Source ID to update' }),
      enabled: Type.Optional(Type.Boolean()),
      trust_score: Type.Optional(Type.Number({ minimum: 0, maximum: 100 })),
      label: Type.Optional(Type.String()),
      fetch_config: Type.Optional(Type.Record(Type.String(), Type.Unknown())),
    }, { additionalProperties: false }),
    execute: async (params: {
      id: number;
      enabled?: boolean;
      trust_score?: number;
      label?: string;
      fetch_config?: Record<string, unknown>;
    }): Promise<string> => {
      try {
        const updateData: Record<string, unknown> = {};
        if (params.enabled !== undefined) updateData.enabled = params.enabled;
        if (params.trust_score !== undefined) updateData.trust_score = params.trust_score;
        if (params.label !== undefined) updateData.label = params.label;
        if (params.fetch_config !== undefined) updateData.fetch_config = params.fetch_config;

        if (Object.keys(updateData).length === 0) {
          return 'No fields to update. Provide at least one of: enabled, trust_score, label, fetch_config.';
        }

        const source = await updateSource(params.id, updateData);

        log.info(`Source updated: [${source.id}] ${source.url}`);

        await emit('source.updated', deps.config.tenantId, { source }).catch(err =>
          log.error('Event emit error (source.updated):', err),
        );

        return [
          `Source updated successfully.`,
          `  ID: ${source.id}`,
          `  URL: ${source.url}`,
          `  Type: ${source.source_type}`,
          `  Label: ${source.label ?? '(none)'}`,
          `  Trust score: ${source.trust_score}`,
          `  Enabled: ${source.enabled}`,
        ].join('\n');
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        log.error('veille_update_source failed', msg);
        return `Error updating source ${params.id}: ${msg}`;
      }
    },
  };
}

export function createRemoveSourceTool(deps: ManageSourcesDeps) {
  return {
    name: 'veille_remove_source' as const,
    description: `Remove a content source by ID (tenant: ${deps.config.tenantId})`,
    parameters: Type.Object({
      id: Type.Number({ description: 'Source ID to delete' }),
    }, { additionalProperties: false }),
    execute: async (params: { id: number }): Promise<string> => {
      try {
        await deleteSource(params.id);
        log.info(`Source deleted: ${params.id}`);

        await emit('source.deleted', deps.config.tenantId, { id: params.id }).catch(err =>
          log.error('Event emit error (source.deleted):', err),
        );

        return `Source ${params.id} has been removed.`;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        log.error('veille_remove_source failed', msg);
        return `Error removing source ${params.id}: ${msg}`;
      }
    },
  };
}
