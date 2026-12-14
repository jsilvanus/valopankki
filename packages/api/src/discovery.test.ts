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

vi.mock('@tunnus/discovery', () => ({
  startServiceDiscovery: vi.fn(async () => {
    throw Object.assign(new Error("Failed to register service 'valopankki' (401): bad secret"), {
      status: 401,
    });
  }),
}));

describe('startValopankkiDiscovery failures', () => {
  it('returns null and warns instead of throwing when Tunnus rejects the client', async () => {
    const warn = vi.fn();
    const handle = await startValopankkiDiscovery(
      {
        DISCOVERY_ENABLED: 'true',
        TUNNUS_CLIENT_ID: 'valopankki',
        TUNNUS_CLIENT_SECRET: 'wrong',
        PUBLIC_URL: 'https://valopankki.example.org',
      },
      { info: vi.fn(), warn },
    );
    expect(handle).toBeNull();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('bad secret'));
  });
});
