import { describe, it, expect, vi } from 'vitest';
import { mockConfig } from '../helpers/fixtures.js';
import { registerAllTools } from '../../src/tools/index.js';
import {
  createAddSourceTool,
  createListSourcesTool,
  createUpdateSourceTool,
  createRemoveSourceTool,
} from '../../src/tools/manage-sources.js';

// Mock saas modules
vi.mock('../../src/saas/event-bus.js', () => ({
  on: vi.fn(() => vi.fn()),
  emit: vi.fn().mockResolvedValue(undefined),
  clearListeners: vi.fn(),
}));

vi.mock('../../src/saas/webhooks.js', () => ({
  deliverWebhooks: vi.fn().mockResolvedValue(undefined),
  createWebhookSubscription: vi.fn(),
  listWebhookSubscriptions: vi.fn().mockResolvedValue([]),
  deleteWebhookSubscription: vi.fn(),
}));

vi.mock('../../src/saas/api-keys.js', () => ({
  createApiKey: vi.fn(),
  validateApiKey: vi.fn(),
  listApiKeys: vi.fn().mockResolvedValue([]),
  revokeApiKey: vi.fn(),
}));

// Mock the db module so tool creation does not require a live DB
vi.mock('../../src/db/index.js', () => ({
  initSupabase: vi.fn(),
  getSupabase: vi.fn(() => ({
    from: vi.fn().mockReturnThis(),
    storage: { from: vi.fn().mockReturnThis() },
  })),
  resetSupabase: vi.fn(),
  getTenant: vi.fn(),
  ensureTenant: vi.fn(),
  createSource: vi.fn(),
  getSource: vi.fn(),
  listSources: vi.fn(),
  updateSource: vi.fn(),
  deleteSource: vi.fn(),
  updateSourceFetchStatus: vi.fn(),
  upsertItem: vi.fn(),
  upsertItems: vi.fn(),
  listItems: vi.fn(),
  getItemsForDigest: vi.fn(),
  updateItemStatus: vi.fn(),
  searchItems: vi.fn(),
  createDigest: vi.fn(),
  getLatestDigest: vi.fn(),
  listDigests: vi.fn(),
  createPublishLog: vi.fn(),
  updatePublishLog: vi.fn(),
  listPublishLogs: vi.fn(),
}));

describe('Tool registration', () => {
  it('registers 10 core tools without saasMode', () => {
    const registerTool = vi.fn();
    const api = { registerTool };
    const deps = {
      config: mockConfig,
      fetcherRegistry: new Map(),
      publisherRegistry: new Map(),
      transformerRegistry: new Map(),
    };

    registerAllTools(api, deps);

    expect(registerTool).toHaveBeenCalledTimes(10);
    const toolNames = registerTool.mock.calls.map((c: any[]) => c[0]);
    expect(toolNames).toContain('veille_add_source');
    expect(toolNames).toContain('veille_list_sources');
    expect(toolNames).toContain('veille_update_source');
    expect(toolNames).toContain('veille_remove_source');
    expect(toolNames).toContain('veille_fetch_now');
    expect(toolNames).toContain('veille_generate_digest');
    expect(toolNames).toContain('veille_transform_content');
    expect(toolNames).toContain('veille_publish');
    expect(toolNames).toContain('veille_search');
    expect(toolNames).toContain('veille_status');
    expect(toolNames).not.toContain('veille_manage_tenant');
    expect(toolNames).not.toContain('veille_manage_webhooks');
    expect(toolNames).not.toContain('veille_manage_api_keys');
  });

  it('registers all 13 tools with saasMode enabled', () => {
    const registerTool = vi.fn();
    const api = { registerTool };
    const deps = {
      config: mockConfig,
      fetcherRegistry: new Map(),
      publisherRegistry: new Map(),
      transformerRegistry: new Map(),
    };

    registerAllTools(api, deps, { saasMode: true });

    expect(registerTool).toHaveBeenCalledTimes(13);
    const toolNames = registerTool.mock.calls.map((c: any[]) => c[0]);
    expect(toolNames).toContain('veille_add_source');
    expect(toolNames).toContain('veille_list_sources');
    expect(toolNames).toContain('veille_update_source');
    expect(toolNames).toContain('veille_remove_source');
    expect(toolNames).toContain('veille_fetch_now');
    expect(toolNames).toContain('veille_generate_digest');
    expect(toolNames).toContain('veille_transform_content');
    expect(toolNames).toContain('veille_publish');
    expect(toolNames).toContain('veille_search');
    expect(toolNames).toContain('veille_status');
    expect(toolNames).toContain('veille_manage_tenant');
    expect(toolNames).toContain('veille_manage_webhooks');
    expect(toolNames).toContain('veille_manage_api_keys');
  });

  it('creates the 4 source-management tools with correct names', () => {
    const deps = { config: mockConfig };

    const addTool = createAddSourceTool(deps);
    const listTool = createListSourcesTool(deps);
    const updateTool = createUpdateSourceTool(deps);
    const removeTool = createRemoveSourceTool(deps);

    expect(addTool.name).toBe('veille_add_source');
    expect(listTool.name).toBe('veille_list_sources');
    expect(updateTool.name).toBe('veille_update_source');
    expect(removeTool.name).toBe('veille_remove_source');
  });

  it('each tool has a description and execute function', () => {
    const deps = { config: mockConfig };

    const tools = [
      createAddSourceTool(deps),
      createListSourcesTool(deps),
      createUpdateSourceTool(deps),
      createRemoveSourceTool(deps),
    ];

    for (const tool of tools) {
      expect(tool.description).toBeTruthy();
      expect(typeof tool.execute).toBe('function');
    }
  });
});
