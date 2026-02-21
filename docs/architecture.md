# Architecture

## Plugin Structure

Lucid Veille is an OpenClaw plugin organized into the following modules:

```
src/
  index.ts              # Plugin entry point: register(api)
  plugin-id.ts          # Plugin constants (ID, name, version)
  types/                # TypeScript interfaces and type aliases
  config/               # Configuration schema, defaults, and loader
  db/                   # Supabase database layer (tenants, sources, items, digests, publish log)
  saas/                 # SaaS layer (event bus, webhooks, API keys, bridge registry) -- opt-in via saasMode
  fetchers/             # Source fetchers (RSS, Twitter, Reddit, HN, Web)
  digest/               # Digest generation (ranking, prompts, formatting)
  content/              # Content transformers (blog post, X thread, LinkedIn post, newsletter)
  publishers/           # Platform publishers (Ghost, WordPress, Twitter, LinkedIn, dev.to, Telegram, Slack, Discord, OpenClaw Channel)
  tools/                # OpenClaw tool registrations (10 core + 3 SaaS)
  commands/             # OpenClaw slash command registrations
  services/             # Background services (scheduler)
  utils/                # Shared utilities (logger, errors, retry, URL, text, date)
```

## Default Architecture: Single-Tenant

The standard deployment model is **one user, one Supabase instance, one plugin configuration**. The user provides their own Supabase URL and service role key. The plugin connects directly to their database and stores everything there.

```
User -> OpenClaw Agent -> Lucid Veille Plugin -> User's Supabase DB
```

There is no shared backend, no multi-tenant routing, and no external service dependencies beyond the user's own Supabase project. The `tenantId` configuration option (default: `personal`) is used internally for data scoping but does not imply multi-tenant infrastructure.

This is the default mode. No additional configuration beyond `supabaseUrl` and `supabaseKey` is required.

## Registry Pattern

Fetchers, publishers, and content transformers all follow the same registry pattern:

1. Each implementation is instantiated with its required configuration.
2. Each instance exposes an `isConfigured()` method that returns `true` only when all required credentials or settings are present.
3. A `create*Registry()` function iterates over all implementations and adds only the configured ones to a `Map` keyed by type.
4. At runtime, callers look up the registry by type key to find the appropriate handler.

This ensures **graceful degradation**: if Twitter credentials are not set, the Twitter fetcher and publisher simply do not register. The rest of the plugin continues to function normally.

### Fetcher Registry

```
Map<SourceType, Fetcher>
```

Source types: `rss`, `twitter`, `reddit`, `hackernews`, `web`.

Each fetcher implements:
- `sourceType` -- the source type key
- `name` -- human-readable name
- `isConfigured()` -- whether the fetcher has everything it needs
- `fetch(source)` -- fetch items from a source, returning `FetchResult`

All fetchers extend `BaseFetcher`, which provides rate limiting (via Bottleneck) and automatic retry logic.

### Publisher Registry

```
Map<PublishPlatform, Publisher>
```

Platforms: `ghost`, `wordpress`, `twitter`, `linkedin`, `devto`, `telegram`, `slack`, `discord`, `openclaw_channel`.

Each publisher implements:
- `platform` -- the platform key
- `name` -- human-readable name
- `isConfigured()` -- whether credentials are present
- `publish(input)` -- publish content, returning `PublishResult`

All publishers extend `BasePublisher`, which provides error handling and logging.

### Transformer Registry

```
Map<ContentFormat, ContentTransformer>
```

Formats: `blog_post`, `x_thread`, `linkedin_post`, `newsletter`.

Each transformer implements:
- `format` -- the content format key
- `name` -- human-readable name
- `buildPrompt(input)` -- build system and user prompts for the LLM

## Data Flow

The core pipeline follows this sequence:

```
Sources -> Fetch -> Items -> Rank -> Digest -> Transform -> Publish
```

### Step by step:

1. **Sources**: Users add content sources (RSS feeds, Twitter accounts, subreddits, etc.) which are stored in the `sources` table.

2. **Fetch**: The fetcher registry dispatches each source to its corresponding fetcher. Fetchers pull content and return normalized `ItemInsert` objects.

3. **Items**: Fetched items are deduplicated by `canonical_url` and stored in the `items` table.

4. **Rank**: When generating a digest, items are scored using a composite formula:
   - `score = 0.4 * relevance + 0.35 * trust + 0.25 * recency`
   - Recency uses exponential decay with a 3-day half-life.
   - Trust comes from the source's `trust_score` (0-100).
   - Relevance comes from the item's `relevance_score` (0-1), defaulting to 0.5.

5. **Digest**: The top-ranked items are formatted into system and user prompts. The OpenClaw agent's LLM generates the digest markdown. The result is stored alongside an HTML conversion.

6. **Transform**: A digest can be transformed into different content formats (blog post, X thread, LinkedIn post, newsletter). Each transformer builds format-specific prompts; the LLM generates the output.

7. **Publish**: Transformed content is dispatched to the appropriate publisher, which handles platform-specific API calls. Results are logged in the `publish_log` table.

## LLM Delegation Pattern

Lucid Veille does **not** call any LLM API directly. Instead, it follows the OpenClaw convention:

- Tools build structured prompts (system prompt + user prompt) based on the data.
- These prompts are returned to the OpenClaw agent framework.
- The agent's configured LLM generates the content.
- The tool then processes the LLM output (e.g., storing the digest or publishing the result).

This means the plugin is LLM-agnostic and works with whatever model the OpenClaw agent is configured to use.

## Database Schema

The plugin uses these tables in Supabase, scoped by `tenant_id`:

### Core Tables

| Table | Purpose |
|-------|---------|
| `tenants` | Tenant identity and configuration |
| `sources` | Content source definitions (URL, type, trust score, fetch config) |
| `items` | Fetched content items (title, summary, URL, tags, scores) |
| `digests` | Generated digest records (markdown/HTML paths, metadata) |
| `publish_log` | Publication audit trail (platform, status, external URL) |

### SaaS Tables (used when `saasMode: true`)

| Table | Purpose |
|-------|---------|
| `webhook_subscriptions` | Webhook endpoint registrations per tenant |
| `api_keys` | API key records (hashed) for external authentication |

## Scheduler

The background scheduler uses `croner` to run three cron jobs:

1. **Fetch job** (`fetchCron`, default `0 6 * * *`): Fetches all enabled sources.
2. **Daily digest** (`dailyDigestCron`, default `0 8 * * *`): Generates a daily digest from recent items.
3. **Weekly digest** (`weeklyDigestCron`, default `0 9 * * 1`): Generates a weekly digest every Monday.

The scheduler is registered as an OpenClaw service, allowing the framework to manage its lifecycle (start/stop).

---

## SaaS Mode (Opt-In)

Everything below this line describes features that are only active when `saasMode: true` is set in the plugin configuration. By default, these features are disabled.

### Multi-Tenancy via RLS

When SaaS mode is enabled, the plugin supports full multi-tenant isolation via Supabase Row-Level Security (RLS). Each tenant gets fully isolated data -- sources, items, digests, and publish logs are all scoped by `tenant_id`.

Key behaviors:

- **Automatic tenant provisioning**: The `ensureTenant()` function creates the tenant record on first use via upsert.
- **Tenant-scoped queries**: All database queries (sources, items, digests, publish log, webhooks, API keys) filter by `tenant_id`.
- **Explicit management**: The `veille_manage_tenant` tool allows creating or inspecting tenants.
- **SaaS tenant resolution**: The SaaS bridge provides a `resolveTenantId()` function that maps the current context (e.g., user ID, organization) to a tenant ID.

### SaaS Bridge Pattern

The bridge pattern (`src/saas/`) enables SaaS platforms like LucidMerged to embed Lucid Veille with full integration:

```typescript
interface PluginBridge {
  resolveTenantId(context: Record<string, unknown>): Promise<string>;
  getStorageAdapter?(): StorageAdapter | null;
  onEvent?(event: BridgeEventPayload): Promise<void>;
  getAgentCapabilities?(): AgentCapability[];
}
```

The bridge is registered via `registerBridge()` and provides:

- **Tenant resolution**: Maps SaaS-level context (user, organization, session) to a Lucid Veille tenant ID.
- **Storage override**: Optionally provides a custom storage adapter for digest content (e.g., S3, GCS).
- **Event handling**: Receives all plugin events for custom processing.
- **Agent capabilities**: Injects additional tools that the agent can use (e.g., `lucid_merged_analyze` for deep analysis).

### Event System

The plugin uses an internal event bus (`src/saas/event-bus.ts`) for decoupled communication:

#### Event Bus

- **`on(event, listener)`**: Subscribe to specific events or `'*'` for all events.
- **`emit(event, tenantId, data)`**: Emit an event with tenant context and payload data.
- **`clearListeners()`**: Remove all registered listeners.

#### Event Types

| Event | Emitted When |
|-------|-------------|
| `source.created` | A new source is added |
| `source.updated` | A source configuration changes |
| `source.deleted` | A source is removed |
| `items.fetched` | Items are fetched from sources |
| `digest.generated` | A digest is generated |
| `content.transformed` | Content is transformed to a new format |
| `content.published` | Content is published to a platform |
| `tenant.created` | A new tenant is provisioned |

### Webhooks

When SaaS mode is active and a bridge is registered, all events are automatically forwarded to registered webhook subscriptions (`src/saas/webhooks.ts`). Webhooks support:

- **Per-tenant subscriptions**: Each tenant manages its own webhook endpoints.
- **Event filtering**: Subscriptions specify which events they want to receive.
- **HMAC signatures**: Optional shared secret enables `X-Veille-Signature` header verification.
- **Fire-and-forget delivery**: Webhooks are delivered in parallel with error isolation.

### API Key Authentication

The API key system (`src/saas/api-keys.ts`) provides authentication for external services:

- **Key generation**: Keys are generated with a `vk_` prefix and 32 random bytes.
- **Secure storage**: Only the SHA-256 hash of the key is stored; the raw key is returned once at creation.
- **Scopes**: Keys can be scoped to specific permissions.
- **Expiration**: Keys support optional expiration dates.
- **Usage tracking**: `last_used_at` is updated on each validation.
- **Tenant isolation**: Keys are scoped per tenant.
