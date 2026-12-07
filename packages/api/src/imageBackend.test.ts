import { describe, it, expect } from 'vitest';
import {
  assertImageBackendReady,
  createImageFleet,
  ImageBackendError,
  loadSharp,
  resolveWorkBackend,
} from './imageBackend.js';

describe('resolveWorkBackend', () => {
  it('defaults to local', () => {
    expect(resolveWorkBackend(undefined)).toBe('local');
    expect(resolveWorkBackend('')).toBe('local');
  });

  it('accepts local and fleet, case-insensitively', () => {
    expect(resolveWorkBackend('local')).toBe('local');
    expect(resolveWorkBackend(' Fleet ')).toBe('fleet');
  });

  it('rejects unknown values', () => {
    expect(() => resolveWorkBackend('remote')).toThrow(ImageBackendError);
  });
});

describe('loadSharp', () => {
  it('reports a missing sharp package as a configuration error', async () => {
    const missing = () => Promise.reject(new Error('Cannot find package sharp'));
    const error = await loadSharp(missing).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ImageBackendError);
    expect((error as ImageBackendError).code).toBe('SHARP_MISSING');
    expect((error as Error).message).toMatch(/WORK_BACKEND=local needs the optional "sharp"/);
  });

  it('returns the default export when sharp loads', async () => {
    const fake = { default: (() => {}) as never };
    await expect(loadSharp(async () => fake)).resolves.toBe(fake.default);
  });
});

describe('assertImageBackendReady', () => {
  it('fails loudly when local is selected but sharp is missing', async () => {
    const missing = () => Promise.reject(new Error('nope'));
    await expect(assertImageBackendReady({ WORK_BACKEND: 'local' }, missing)).rejects.toMatchObject(
      {
        code: 'SHARP_MISSING',
      },
    );
  });

  it('requires FFFLEET_URL when fleet is selected', async () => {
    await expect(assertImageBackendReady({ WORK_BACKEND: 'fleet' })).rejects.toMatchObject({
      code: 'FLEET_URL_MISSING',
    });
  });

  it('accepts fleet with a URL and no local sharp', async () => {
    await expect(
      assertImageBackendReady({ WORK_BACKEND: 'fleet', FFFLEET_URL: 'http://orchestrator:3000' }),
    ).resolves.toBe('fleet');
  });
});

describe('createImageFleet', () => {
  it('needs a token or client credentials', () => {
    expect(() => createImageFleet({ FFFLEET_URL: 'http://x' })).toThrow(
      expect.objectContaining({ code: 'FLEET_CREDENTIALS_MISSING' }),
    );
  });

  it('builds a remote client that does not fall back to local', () => {
    const fleet = createImageFleet({ FFFLEET_URL: 'http://x', FFFLEET_TOKEN: 't' });
    expect(fleet.mode).toBe('remote');
  });
});
