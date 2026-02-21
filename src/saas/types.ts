export type BridgeEvent =
  | 'source.created' | 'source.updated' | 'source.deleted'
  | 'items.fetched' | 'digest.generated' | 'content.transformed'
  | 'content.published' | 'tenant.created';

export interface BridgeEventPayload {
  event: BridgeEvent;
  tenantId: string;
  timestamp: string;
  data: Record<string, unknown>;
}

export interface WebhookSubscription {
  id: number;
  tenant_id: string;
  url: string;
  events: BridgeEvent[];
  secret?: string;
  enabled: boolean;
  created_at: string;
}

export interface WebhookSubscriptionInsert {
  tenant_id: string;
  url: string;
  events: BridgeEvent[];
  secret?: string;
  enabled?: boolean;
}

export interface ApiKey {
  id: number;
  tenant_id: string;
  key_hash: string;
  label: string | null;
  scopes: string[];
  expires_at: string | null;
  created_at: string;
  last_used_at: string | null;
}

// The PluginBridge is what a SaaS implements to integrate
export interface PluginBridge {
  // Tenant management
  resolveTenantId(context: Record<string, unknown>): Promise<string>;

  // Storage override — SaaS can provide its own storage backend
  getStorageAdapter?(): StorageAdapter | null;

  // Event handling — SaaS receives events
  onEvent?(event: BridgeEventPayload): Promise<void>;

  // Agent delegation — SaaS can inject its own agent capabilities
  getAgentCapabilities?(): AgentCapability[];
}

export interface StorageAdapter {
  // Read/write content (digests, etc.)
  put(path: string, content: string | Buffer, contentType?: string): Promise<string>;
  get(path: string): Promise<string | Buffer | null>;
  delete(path: string): Promise<void>;
  getPublicUrl(path: string): string;
}

export interface AgentCapability {
  name: string;
  description: string;
  execute(params: Record<string, unknown>): Promise<unknown>;
}
