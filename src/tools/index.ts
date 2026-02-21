import type {
  PluginConfig,
  SourceType,
  Fetcher,
  PublishPlatform,
  Publisher,
  ContentFormat,
  ContentTransformer,
} from '../types/index.js';
import {
  createAddSourceTool,
  createListSourcesTool,
  createUpdateSourceTool,
  createRemoveSourceTool,
} from './manage-sources.js';
import { createFetchNowTool } from './fetch-now.js';
import { createGenerateDigestTool } from './generate-digest.js';
import { createTransformContentTool } from './transform-content.js';
import { createPublishContentTool } from './publish-content.js';
import { createSearchItemsTool } from './search-items.js';
import { createStatusTool } from './status.js';
import { createManageTenantsTool } from './manage-tenants.js';
import { createManageWebhooksTool } from './manage-webhooks.js';
import { createManageApiKeysTool } from './manage-api-keys.js';

export interface ToolDependencies {
  config: PluginConfig;
  fetcherRegistry: Map<SourceType, Fetcher>;
  publisherRegistry: Map<PublishPlatform, Publisher>;
  transformerRegistry: Map<ContentFormat, ContentTransformer>;
}

/**
 * Register all Lucid Veille tools with the OpenClaw API.
 *
 * Each tool is created via a factory function that receives the shared
 * dependencies (config, registries). The resulting tool definition is then
 * registered with `api.registerTool(name, toolDef)`.
 *
 * The 3 SaaS tools (manage_tenant, manage_webhooks, manage_api_keys) are only
 * registered when `opts.saasMode` is true. The 10 core tools always register.
 */
export function registerAllTools(api: any, deps: ToolDependencies, opts?: { saasMode?: boolean }): void {
  const sourceDeps = { config: deps.config };
  const fetchDeps = { config: deps.config, fetcherRegistry: deps.fetcherRegistry };
  const digestDeps = { config: deps.config };
  const transformDeps = { config: deps.config, transformerRegistry: deps.transformerRegistry };
  const publishDeps = { config: deps.config, publisherRegistry: deps.publisherRegistry };
  const searchDeps = { config: deps.config };
  const statusDeps = {
    config: deps.config,
    fetcherRegistry: deps.fetcherRegistry,
    publisherRegistry: deps.publisherRegistry,
  };

  // Core tools — always registered
  const tools: Array<{ name: string; [key: string]: unknown }> = [
    createAddSourceTool(sourceDeps),
    createListSourcesTool(sourceDeps),
    createUpdateSourceTool(sourceDeps),
    createRemoveSourceTool(sourceDeps),
    createFetchNowTool(fetchDeps),
    createGenerateDigestTool(digestDeps),
    createTransformContentTool(transformDeps),
    createPublishContentTool(publishDeps),
    createSearchItemsTool(searchDeps),
    createStatusTool(statusDeps),
  ];

  // SaaS tools — only when saasMode is enabled
  if (opts?.saasMode) {
    const tenantDeps = { config: deps.config };
    const webhookDeps = { config: deps.config };
    const apiKeyDeps = { config: deps.config };

    tools.push(
      createManageTenantsTool(tenantDeps),
      createManageWebhooksTool(webhookDeps),
      createManageApiKeysTool(apiKeyDeps),
    );
  }

  for (const tool of tools) {
    const { name, ...toolDef } = tool;
    api.registerTool(name, toolDef);
  }
}

// Re-export factory functions for individual tool usage
export { createAddSourceTool, createListSourcesTool, createUpdateSourceTool, createRemoveSourceTool } from './manage-sources.js';
export { createFetchNowTool } from './fetch-now.js';
export { createGenerateDigestTool } from './generate-digest.js';
export { createTransformContentTool } from './transform-content.js';
export { createPublishContentTool } from './publish-content.js';
export { createSearchItemsTool } from './search-items.js';
export { createStatusTool } from './status.js';
export { createManageTenantsTool } from './manage-tenants.js';
export { createManageWebhooksTool } from './manage-webhooks.js';
export { createManageApiKeysTool } from './manage-api-keys.js';
