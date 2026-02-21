import type { PluginBridge, StorageAdapter, AgentCapability } from './types.js';
import { on } from './event-bus.js';
import { deliverWebhooks } from './webhooks.js';
import { log } from '../utils/logger.js';

let currentBridge: PluginBridge | null = null;

export function registerBridge(bridge: PluginBridge): void {
  currentBridge = bridge;
  log.info('SaaS bridge registered');

  // Wire up bridge event handler + webhook delivery
  if (bridge.onEvent) {
    on('*', (payload) => bridge.onEvent!(payload));
  }

  // Always deliver webhooks for all events
  on('*', (payload) => deliverWebhooks(payload));
}

export function getBridge(): PluginBridge | null {
  return currentBridge;
}

export function getStorageAdapter(): StorageAdapter | null {
  return currentBridge?.getStorageAdapter?.() ?? null;
}

export function getAgentCapabilities(): AgentCapability[] {
  return currentBridge?.getAgentCapabilities?.() ?? [];
}

export function resetBridge(): void {
  currentBridge = null;
}
