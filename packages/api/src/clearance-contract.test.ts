import { describe, expect, it } from 'vitest';
import { assetIdPattern, canvaAssetName, CLEARANCE_FORMATS } from './clearance-contract.js';

const UUID = '3f2a9c10-1b2c-4d5e-8f90-a1b2c3d4e5f6';

describe('clearance contract', () => {
  it('accepts tenant-prefixed UUID asset IDs only', () => {
    const pattern = assetIdPattern('riihimaki');
    expect(pattern.test(`riihimaki-${UUID}`)).toBe(true);
    expect(pattern.test(UUID)).toBe(false);
    expect(pattern.test(`helsinki-${UUID}`)).toBe(false);
  });

  it('derives a stable hash-style Canva name from the asset ID', () => {
    const name = canvaAssetName('riihimaki', `riihimaki-${UUID}`);
    expect(name).toMatch(/^riihimaki-[0-9a-f]{12}$/);
    expect(canvaAssetName('riihimaki', `riihimaki-${UUID}`)).toBe(name);
  });

  it('lists unique format codes', () => {
    const codes = CLEARANCE_FORMATS.map((f) => f.code);
    expect(new Set(codes).size).toBe(codes.length);
  });
});
