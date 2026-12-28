import { describe, it, expect } from 'vitest';
import {
  findOrganizationForParish,
  isAllowedParishSlug,
  isSuperuserGroup,
  RESERVED_PARISH_SLUGS,
} from './auth.js';
import { PrismaClient } from '@prisma/client';

const adminPrisma = new PrismaClient({
  datasources: { db: { url: 'postgresql://valopankki:valopankki@localhost:5433/valopankki' } },
});
const appPrisma = new PrismaClient({
  datasources: {
    db: { url: 'postgresql://valopankki_app:valopankki_app@localhost:5433/valopankki' },
  },
});

const stamp = Date.now();

describe('Superuser groups', () => {
  it('no longer counts a parish-less valopankki-all-admin group as superuser', () => {
    expect(isSuperuserGroup('valopankki-all-admin')).toBe(false);
  });

  it('counts the platform admin group, and keeps the two old names until checked', () => {
    expect(isSuperuserGroup('platform/valopankki-admin')).toBe(true);
    expect(isSuperuserGroup('valopankki-superuser')).toBe(true);
    expect(isSuperuserGroup('valopankki-platform-admin')).toBe(true);
  });

  it('does not count a parish admin group as superuser', () => {
    expect(isSuperuserGroup('parish/riihimaki/valopankki-all-admin')).toBe(false);
  });
});

describe('Reserved organization slugs', () => {
  it('refuses "parish" and "platform" as organization slugs', () => {
    expect([...RESERVED_PARISH_SLUGS].sort()).toEqual(['parish', 'platform']);
    expect(isAllowedParishSlug('parish')).toBe(false);
    expect(isAllowedParishSlug('platform')).toBe(false);
  });

  it('still allows an ordinary parish slug', () => {
    expect(isAllowedParishSlug('riihimaki')).toBe(true);
  });
});

describe('Parish lookup never creates a parish', () => {
  it('returns null for an unknown slug and creates nothing', async () => {
    const slug = `unknown-parish-${stamp}`;
    expect(await findOrganizationForParish(slug, appPrisma)).toBeNull();
    expect(await adminPrisma.organization.findUnique({ where: { slug } })).toBeNull();
  });

  it('returns null for a reserved slug even if such a row existed', async () => {
    expect(await findOrganizationForParish('platform', appPrisma)).toBeNull();
    expect(await findOrganizationForParish('parish', appPrisma)).toBeNull();
  });

  it('finds an existing parish', async () => {
    const slug = `existing-parish-${stamp}`;
    const org = await adminPrisma.organization.create({ data: { name: 'Existing', slug } });
    const found = await findOrganizationForParish(slug, appPrisma);
    expect(found?.id).toBe(org.id);
  });
});
