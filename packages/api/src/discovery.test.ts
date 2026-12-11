import { describe, expect, it, vi } from 'vitest';
import { startValopankkiDiscovery } from './discovery.js';

const silent = { info: vi.fn(), warn: vi.fn() };

describe('startValopankkiDiscovery', () => {
  it('is off unless DISCOVERY_ENABLED is set', async () => {
    const handle = await startValopankkiDiscovery(
      { TUNNUS_CLIENT_ID: 'a', TUNNUS_CLIENT_SECRET: 'b', PUBLIC_URL: 'https://x' },
      silent,
    );
    expect(handle).toBeNull();
  });

  it('skips with a warning when credentials are missing', async () => {
    const warn = vi.fn();
    const handle = await startValopankkiDiscovery(
      { DISCOVERY_ENABLED: 'true', PUBLIC_URL: 'https://x' },
      { info: vi.fn(), warn },
    );
    expect(handle).toBeNull();
    expect(warn).toHaveBeenCalledOnce();
  });
});
