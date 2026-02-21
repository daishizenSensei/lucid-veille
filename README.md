# Lucid Veille

A standard OpenClaw plugin for automated content monitoring, AI digest generation, and multi-platform publishing. You bring your own Supabase database -- the plugin connects directly to it. No hosted backend required.

## Features

- **Multi-source monitoring**: RSS, Twitter/X, Reddit, Hacker News, web pages
- **AI-powered digests**: Daily and weekly digests with intelligent ranking
- **Content transformation**: Blog posts, X threads, LinkedIn posts, newsletters
- **Multi-platform publishing**: Ghost, WordPress, Twitter, LinkedIn, dev.to, Telegram, Slack, Discord
- **Scheduled automation**: Configurable cron-based fetch and digest schedules
- **Full-text search**: Search across all collected items

## Installation

```bash
npm install @raijinlabs/veille
```

Or add to your OpenClaw workspace config.

## Configuration

Set environment variables or configure via OpenClaw plugin settings:

### Required
- `SUPABASE_URL` -- Your Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY` -- Your Supabase service role key

That's it. Point the plugin at your own Supabase instance and you're ready to go.

### Optional
See `.env.example` for all available configuration options including Twitter, Ghost, WordPress, LinkedIn, dev.to, Telegram, Slack, and Discord credentials.

## Database Setup

Run the SQL migrations in order against your Supabase database:

```bash
# In Supabase SQL editor, run:
migrations/001_veille_mvp.sql
migrations/002_schema_evolution.sql
migrations/003_publish_log.sql
```

## Development

```bash
npm install
npm run typecheck    # Type checking
npm run lint         # Linting
npm run test         # Run tests
npm run test:coverage # Coverage report
npm run build        # Build for distribution
```

## Tools

By default, Lucid Veille registers **10 core tools** with the OpenClaw agent framework:

| Tool | Description |
|------|-------------|
| `veille_add_source` | Add a content source to monitor |
| `veille_list_sources` | List monitored sources |
| `veille_update_source` | Update source configuration |
| `veille_remove_source` | Remove a source |
| `veille_fetch_now` | Fetch content immediately |
| `veille_generate_digest` | Generate a daily or weekly digest |
| `veille_transform_content` | Transform digest into blog post, thread, etc. |
| `veille_publish` | Publish content to a platform |
| `veille_search` | Search collected items |
| `veille_status` | View system status |

When `saasMode` is enabled, **3 additional tools** become available:

| Tool | Description | Requires |
|------|-------------|----------|
| `veille_manage_tenant` | Create or view tenant information | `saasMode: true` |
| `veille_manage_webhooks` | Manage webhook subscriptions | `saasMode: true` |
| `veille_manage_api_keys` | Manage API keys for external authentication | `saasMode: true` |

## Architecture

- **Fetcher registry**: Each source type implements the `Fetcher` interface
- **Publisher registry**: Each platform implements the `Publisher` interface
- **Content transformers**: Each output format implements `ContentTransformer`
- **Graceful degradation**: Unconfigured fetchers/publishers simply don't register
- **LLM via agent context**: Tools return prompts; OpenClaw's agent LLM generates content

## Default Deployment: Single-Tenant

The standard deployment model is simple: **one user, one Supabase instance, one plugin configuration**. You provide your own Supabase URL and service role key. The plugin connects to your database and stores everything there -- sources, items, digests, and publish logs. No multi-tenant complexity, no shared infrastructure.

The `tenantId` configuration option (env: `VEILLE_TENANT_ID`, default: `personal`) is used internally for data scoping but in single-tenant mode you can leave it at the default.

---

## SaaS Mode (Opt-In)

For platforms like LucidMerged that want to host multiple tenants behind a single deployment, Lucid Veille supports an opt-in SaaS mode activated by setting `saasMode: true` in the plugin configuration (env: `VEILLE_SAAS_MODE=true`).

SaaS mode enables:

- **Multi-tenant isolation**: Supabase RLS-based tenant isolation with dynamic tenant resolution
- **Webhook subscriptions**: Async event delivery to external services
- **API key management**: Authentication for external service access
- **SaaS bridge interface**: Embed the plugin in a SaaS platform with custom event handling and agent capability injection

### SaaS Bridge Integration

The SaaS bridge pattern allows platforms to embed Lucid Veille with full multi-tenant support, custom event handling, and agent capability injection.

```typescript
import register from '@raijinlabs/veille';

// Your SaaS provides a bridge
register(api, {
  saasMode: true,
  bridge: {
    resolveTenantId: async (ctx) => ctx.userId,
    onEvent: async (event) => {
      // Handle events from the plugin
      console.log('Veille event:', event);
    },
    getAgentCapabilities: () => [{
      name: 'lucid_merged_analyze',
      description: 'Deep analysis via LucidMerged agents',
      execute: async (params) => { /* ... */ },
    }],
  },
});
```

### Webhook Subscriptions

Register webhook endpoints to receive async event delivery. Webhooks are scoped per tenant and support HMAC signature verification via a shared secret. Use the `veille_manage_webhooks` tool to create, list, or remove webhook subscriptions.

### API Keys

Generate API keys for external service authentication. Keys are scoped per tenant and support permission scopes and expiration. Use the `veille_manage_api_keys` tool to create, list, or revoke API keys.

### Event Types

The following event types are emitted by the plugin when SaaS mode is enabled:

| Event | Description |
|-------|-------------|
| `source.created` | A new content source was added |
| `source.updated` | A source configuration was modified |
| `source.deleted` | A source was removed |
| `items.fetched` | New items were fetched from sources |
| `digest.generated` | A digest was generated |
| `content.transformed` | Content was transformed into a new format |
| `content.published` | Content was published to a platform |
| `tenant.created` | A new tenant was created |

## License

MIT
