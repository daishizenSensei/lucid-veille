import { Type } from '@sinclair/typebox';
import type { PluginConfig } from '../types/index.js';
import { ensureTenant, getTenant } from '../db/tenants.js';

interface TenantDeps {
  config: PluginConfig;
}

export function createManageTenantsTool(deps: TenantDeps) {
  return {
    name: 'veille_manage_tenant',
    description: 'Create or view tenant information for multi-tenant isolation',
    parameters: Type.Object({
      action: Type.Union([Type.Literal('create'), Type.Literal('info')], {
        description: 'Action to perform',
      }),
      tenant_id: Type.Optional(Type.String({ description: 'Tenant ID (defaults to current)' })),
      name: Type.Optional(Type.String({ description: 'Tenant display name (for create)' })),
    }, { additionalProperties: false }),
    execute: async (params: { action: string; tenant_id?: string; name?: string }) => {
      const tenantId = params.tenant_id ?? deps.config.tenantId;

      try {
        if (params.action === 'create') {
          const tenant = await ensureTenant(tenantId, params.name);
          return `Tenant created/confirmed: ${tenant.id} (${tenant.name})`;
        } else {
          const tenant = await getTenant(tenantId);
          if (!tenant) return `Tenant "${tenantId}" not found.`;
          return `Tenant: ${tenant.id}\nName: ${tenant.name}`;
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        return `Error: ${msg}`;
      }
    },
  };
}
