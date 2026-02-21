import { describe, it, expect, vi, beforeEach } from 'vitest';
import { on, emit, clearListeners } from '../../../src/saas/event-bus.js';

describe('Event Bus', () => {
  beforeEach(() => {
    clearListeners();
  });

  it('dispatches events to specific listeners', async () => {
    const listener = vi.fn();
    on('source.created', listener);

    await emit('source.created', 'tenant-1', { id: 1 });

    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'source.created',
        tenantId: 'tenant-1',
        data: { id: 1 },
      }),
    );
  });

  it('dispatches events to wildcard listeners', async () => {
    const listener = vi.fn();
    on('*', listener);

    await emit('items.fetched', 'tenant-1', { count: 5 });

    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener.mock.calls[0][0].event).toBe('items.fetched');
  });

  it('does not dispatch to unrelated listeners', async () => {
    const listener = vi.fn();
    on('source.created', listener);

    await emit('digest.generated', 'tenant-1', {});

    expect(listener).not.toHaveBeenCalled();
  });

  it('unsubscribe function works', async () => {
    const listener = vi.fn();
    const unsub = on('source.created', listener);
    unsub();

    await emit('source.created', 'tenant-1', {});

    expect(listener).not.toHaveBeenCalled();
  });

  it('includes timestamp in payload', async () => {
    const listener = vi.fn();
    on('*', listener);

    await emit('source.created', 'tenant-1', {});

    expect(listener.mock.calls[0][0].timestamp).toBeTruthy();
  });
});
