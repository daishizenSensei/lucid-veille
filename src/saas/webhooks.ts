import { getSupabase } from '../db/client.js';
import { log } from '../utils/logger.js';
import type { BridgeEventPayload, WebhookSubscription, WebhookSubscriptionInsert } from './types.js';

export async function deliverWebhooks(payload: BridgeEventPayload): Promise<void> {
  // Fetch active subscriptions for this tenant + event
  try {
    const db = getSupabase();
    const { data: subs } = await db
      .from('webhook_subscriptions')
      .select('*')
      .eq('tenant_id', payload.tenantId)
      .eq('enabled', true)
      .contains('events', [payload.event]);

    if (!subs?.length) return;

    // Fire webhooks in parallel (fire-and-forget with error logging)
    await Promise.allSettled(
      subs.map(async (sub: WebhookSubscription) => {
        try {
          const headers: Record<string, string> = { 'Content-Type': 'application/json' };
          if (sub.secret) {
            // HMAC signature for webhook verification
            const encoder = new TextEncoder();
            const key = await crypto.subtle.importKey(
              'raw', encoder.encode(sub.secret),
              { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
            );
            const signature = await crypto.subtle.sign(
              'HMAC', key, encoder.encode(JSON.stringify(payload))
            );
            headers['X-Veille-Signature'] = Buffer.from(signature).toString('hex');
          }

          const resp = await fetch(sub.url, {
            method: 'POST',
            headers,
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(10000),
          });

          if (!resp.ok) {
            log.warn(`Webhook delivery to ${sub.url} returned ${resp.status}`);
          }
        } catch (err) {
          log.error(`Webhook delivery to ${sub.url} failed:`, err);
        }
      })
    );
  } catch (err) {
    log.error('Failed to fetch webhook subscriptions:', err);
  }
}

// CRUD for webhook subscriptions
export async function createWebhookSubscription(data: WebhookSubscriptionInsert): Promise<WebhookSubscription> {
  const db = getSupabase();
  const { data: sub, error } = await db.from('webhook_subscriptions').insert(data).select().single();
  if (error) throw error;
  return sub;
}

export async function listWebhookSubscriptions(tenantId: string): Promise<WebhookSubscription[]> {
  const db = getSupabase();
  const { data, error } = await db.from('webhook_subscriptions').select('*').eq('tenant_id', tenantId);
  if (error) throw error;
  return data ?? [];
}

export async function deleteWebhookSubscription(id: number): Promise<void> {
  const db = getSupabase();
  const { error } = await db.from('webhook_subscriptions').delete().eq('id', id);
  if (error) throw error;
}
