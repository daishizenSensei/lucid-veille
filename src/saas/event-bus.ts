import type { BridgeEvent, BridgeEventPayload } from './types.js';
import { log } from '../utils/logger.js';

type EventListener = (payload: BridgeEventPayload) => void | Promise<void>;

const listeners = new Map<BridgeEvent | '*', Set<EventListener>>();

export function on(event: BridgeEvent | '*', listener: EventListener): () => void {
  if (!listeners.has(event)) listeners.set(event, new Set());
  listeners.get(event)!.add(listener);
  return () => { listeners.get(event)?.delete(listener); };
}

export async function emit(event: BridgeEvent, tenantId: string, data: Record<string, unknown>): Promise<void> {
  const payload: BridgeEventPayload = {
    event,
    tenantId,
    timestamp: new Date().toISOString(),
    data,
  };

  // Notify local listeners
  const specific = listeners.get(event);
  const wildcard = listeners.get('*');
  const all = [...(specific ?? []), ...(wildcard ?? [])];

  for (const listener of all) {
    try {
      await listener(payload);
    } catch (err) {
      log.error(`Event listener error for ${event}:`, err);
    }
  }
}

export function clearListeners(): void {
  listeners.clear();
}
