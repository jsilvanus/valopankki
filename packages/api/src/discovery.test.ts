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

describe('startValopankkiDiscovery names', () => {
  it('registers "service (organization)" and the Mediakirjasto export target', async () => {
    const { startServiceDiscovery } = await import('@tunnus/discovery');
    const start = vi.fn(async () => {});
    vi.mocked(startServiceDiscovery).mockImplementationOnce(async () => ({ start }) as never);

    const handle = await startValopankkiDiscovery(
      {
        DISCOVERY_ENABLED: 'true',
        TUNNUS_CLIENT_ID: 'valopankki-discovery',
        TUNNUS_CLIENT_SECRET: 'secret',
        PUBLIC_URL: 'https://valopankki.example.org',
      },
      { info: vi.fn(), warn: vi.fn() },
    );
    expect(handle).not.toBeNull();

    const options = vi.mocked(startServiceDiscovery).mock.calls.at(-1)![0] as {
      service: {
        name: string;
        metadata: {
          organization?: string;
          export_targets: { name: string; description?: string }[];
        };
      };
    };
    expect(options.service.name).toBe('Valopankki (Riihimäen seurakunta)');
    expect(options.service.metadata.export_targets[0].name).toBe(
      'Valopankki - Mediakirjasto (Riihimäen seurakunta)',
    );
    expect(options.service.metadata.export_targets[0]).toMatchObject({
      description: 'Mediakirjasto',
    });
    expect(options.service.metadata).toMatchObject({ organization: 'Riihimäen seurakunta' });
  });

  it('uses DISCOVERY_ORGANIZATION for the parish in both names', async () => {
    const { startServiceDiscovery } = await import('@tunnus/discovery');
    vi.mocked(startServiceDiscovery).mockImplementationOnce(
      async () => ({ start: async () => {} }) as never,
    );

    await startValopankkiDiscovery(
      {
        DISCOVERY_ENABLED: 'true',
        DISCOVERY_ORGANIZATION: 'Nuorisotyö',
        TUNNUS_CLIENT_ID: 'valopankki-discovery',
        TUNNUS_CLIENT_SECRET: 'secret',
        PUBLIC_URL: 'https://valopankki.example.org',
      },
      { info: vi.fn(), warn: vi.fn() },
    );
    const options = vi.mocked(startServiceDiscovery).mock.calls.at(-1)![0] as {
      service: { name: string };
    };
    expect(options.service.name).toBe('Valopankki (Nuorisotyö)');
  });
});

describe('startValopankkiDiscovery environment', () => {
  it('sends DISCOVERY_ENVIRONMENT with the registration', async () => {
    const { startServiceDiscovery } = await import('@tunnus/discovery');
    vi.mocked(startServiceDiscovery).mockClear();
    vi.mocked(startServiceDiscovery).mockImplementationOnce(
      async () => ({ start: vi.fn(async () => {}) }) as never,
    );
    await startValopankkiDiscovery(
      {
        DISCOVERY_ENABLED: 'true',
        TUNNUS_CLIENT_ID: 'valopankki-discovery',
        TUNNUS_CLIENT_SECRET: 'secret',
        PUBLIC_URL: 'https://valopankki.example.org',
        DISCOVERY_ENVIRONMENT: 'staging',
      },
      silent,
    );
    expect(vi.mocked(startServiceDiscovery).mock.calls[0]?.[0]).toMatchObject({
      environment: 'staging',
    });
  });

  it('sends no environment when DISCOVERY_ENVIRONMENT is not set', async () => {
    const { startServiceDiscovery } = await import('@tunnus/discovery');
    vi.mocked(startServiceDiscovery).mockClear();
    vi.mocked(startServiceDiscovery).mockImplementationOnce(
      async () => ({ start: vi.fn(async () => {}) }) as never,
    );
    await startValopankkiDiscovery(
      {
        DISCOVERY_ENABLED: 'true',
        TUNNUS_CLIENT_ID: 'valopankki-discovery',
        TUNNUS_CLIENT_SECRET: 'secret',
        PUBLIC_URL: 'https://valopankki.example.org',
      },
      silent,
    );
    expect(vi.mocked(startServiceDiscovery).mock.calls[0]?.[0]?.environment).toBeUndefined();
  });

  it('does not send an invalid label, and says so', async () => {
    const { startServiceDiscovery } = await import('@tunnus/discovery');
    const warn = vi.fn();
    vi.mocked(startServiceDiscovery).mockClear();
    vi.mocked(startServiceDiscovery).mockImplementationOnce(
      async () => ({ start: vi.fn(async () => {}) }) as never,
    );
    await startValopankkiDiscovery(
      {
        DISCOVERY_ENABLED: 'true',
        TUNNUS_CLIENT_ID: 'valopankki-discovery',
        TUNNUS_CLIENT_SECRET: 'secret',
        PUBLIC_URL: 'https://valopankki.example.org',
        DISCOVERY_ENVIRONMENT: 'Staging Area',
      },
      { info: vi.fn(), warn },
    );
    expect(vi.mocked(startServiceDiscovery).mock.calls[0]?.[0]?.environment).toBeUndefined();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('DISCOVERY_ENVIRONMENT'));
  });
});
