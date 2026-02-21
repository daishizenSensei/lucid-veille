import { describe, it, expect, vi } from 'vitest';

// Mock all external dependencies so register() can run without a real Supabase
vi.mock('../../src/db/client.js', () => ({
  initSupabase: vi.fn(),
  getSupabase: vi.fn(() => ({
    from: vi.fn().mockReturnThis(),
    storage: { from: vi.fn().mockReturnThis() },
  })),
  resetSupabase: vi.fn(),
}));

vi.mock('../../src/db/tenants.js', () => ({
  ensureTenant: vi.fn().mockResolvedValue(undefined),
  getTenant: vi.fn(),
}));

vi.mock('../../src/db/sources.js', () => ({
  createSource: vi.fn(),
  getSource: vi.fn(),
  listSources: vi.fn(),
  updateSource: vi.fn(),
  deleteSource: vi.fn(),
  updateSourceFetchStatus: vi.fn(),
}));

vi.mock('../../src/db/items.js', () => ({
  upsertItem: vi.fn(),
  upsertItems: vi.fn(),
  listItems: vi.fn(),
  getItemsForDigest: vi.fn(),
  updateItemStatus: vi.fn(),
  searchItems: vi.fn(),
}));

vi.mock('../../src/db/digests.js', () => ({
  createDigest: vi.fn(),
  getLatestDigest: vi.fn(),
  listDigests: vi.fn(),
}));

vi.mock('../../src/db/publish-log.js', () => ({
  createPublishLog: vi.fn(),
  updatePublishLog: vi.fn(),
  listPublishLogs: vi.fn(),
}));

vi.mock('bottleneck', () => ({
  default: vi.fn().mockImplementation(() => ({
    schedule: vi.fn((fn: () => Promise<any>) => fn()),
    disconnect: vi.fn(),
  })),
}));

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

vi.mock('../../src/saas/bridge-registry.js', () => ({
  registerBridge: vi.fn(),
  getBridge: vi.fn(() => null),
  getStorageAdapter: vi.fn(() => null),
  getAgentCapabilities: vi.fn(() => []),
  resetBridge: vi.fn(),
}));

import register from '../../src/index.js';

describe('Plugin smoke test', () => {
  it('registers without errors when Supabase is not configured', () => {
    const api = {
      config: {},
      registerTool: vi.fn(),
      registerCommand: vi.fn(),
      registerService: vi.fn(),
    };

    expect(() => register(api)).not.toThrow();
    expect(api.registerTool).toHaveBeenCalled();
    expect(api.registerCommand).toHaveBeenCalled();
    expect(api.registerService).toHaveBeenCalled();
  });

  it('registers 10 core tools without saasMode', () => {
    const api = {
      config: { supabaseUrl: 'https://test.supabase.co', supabaseKey: 'key' },
      registerTool: vi.fn(),
      registerCommand: vi.fn(),
      registerService: vi.fn(),
    };

    register(api);

    expect(api.registerTool).toHaveBeenCalledTimes(10);
    expect(api.registerCommand).toHaveBeenCalledTimes(3);
    expect(api.registerService).toHaveBeenCalledTimes(1);
  });

  it('registers all 13 tools and 3 commands with saasMode enabled', () => {
    const api = {
      config: { supabaseUrl: 'https://test.supabase.co', supabaseKey: 'key', saasMode: true },
      registerTool: vi.fn(),
      registerCommand: vi.fn(),
      registerService: vi.fn(),
    };

    register(api);

    expect(api.registerTool).toHaveBeenCalledTimes(13);
    expect(api.registerCommand).toHaveBeenCalledTimes(3);
    expect(api.registerService).toHaveBeenCalledTimes(1);
  });

  it('enables saasMode when api.bridge is provided', () => {
    const api = {
      config: { supabaseUrl: 'https://test.supabase.co', supabaseKey: 'key' },
      bridge: { resolveTenantId: vi.fn() },
      registerTool: vi.fn(),
      registerCommand: vi.fn(),
      registerService: vi.fn(),
    };

    register(api);

    expect(api.registerTool).toHaveBeenCalledTimes(13);
  });
});
