import { getSupabase } from '../db/client.js';
import { randomBytes, createHash } from 'crypto';
import type { ApiKey } from './types.js';

function hashKey(key: string): string {
  return createHash('sha256').update(key).digest('hex');
}

export async function createApiKey(tenantId: string, label?: string, scopes?: string[]): Promise<{ key: string; record: ApiKey }> {
  const raw = `vk_${randomBytes(32).toString('hex')}`;
  const db = getSupabase();
  const { data, error } = await db.from('api_keys').insert({
    tenant_id: tenantId,
    key_hash: hashKey(raw),
    label: label ?? null,
    scopes: scopes ?? [],
  }).select().single();
  if (error) throw error;
  return { key: raw, record: data };
}

export async function validateApiKey(key: string): Promise<ApiKey | null> {
  const db = getSupabase();
  const { data, error } = await db.from('api_keys')
    .select('*')
    .eq('key_hash', hashKey(key))
    .maybeSingle();
  if (error || !data) return null;

  // Check expiry
  if (data.expires_at && new Date(data.expires_at) < new Date()) return null;

  // Update last_used_at
  await db.from('api_keys').update({ last_used_at: new Date().toISOString() }).eq('id', data.id);

  return data;
}

export async function listApiKeys(tenantId: string): Promise<ApiKey[]> {
  const db = getSupabase();
  const { data, error } = await db.from('api_keys').select('*').eq('tenant_id', tenantId);
  if (error) throw error;
  return data ?? [];
}

export async function revokeApiKey(id: number): Promise<void> {
  const db = getSupabase();
  const { error } = await db.from('api_keys').delete().eq('id', id);
  if (error) throw error;
}
