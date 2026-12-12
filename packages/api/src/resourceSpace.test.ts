import { describe, expect, it } from 'vitest';
import {
  encryptResourceSpaceCredential,
  decryptResourceSpaceCredential,
  hashResourceSpacePassword,
  verifyResourceSpacePassword,
  validateResourceSpaceUrl,
  TtlCache,
} from './services/resourceSpace.js';

describe('ResourceSpace integration security', () => {
  it('encrypts and decrypts credentials with AES-GCM', () => {
    process.env.RESOURCE_SPACE_CREDENTIAL_KEY = '11'.repeat(32);
    const encrypted = encryptResourceSpaceCredential('secret-value');
    expect(encrypted.ciphertext).not.toContain('secret-value');
    expect(decryptResourceSpaceCredential(encrypted)).toBe('secret-value');
  });

  it('uses scrypt verification for password credentials', () => {
    const verifier = hashResourceSpacePassword('correct horse battery staple');
    expect(verifier.startsWith('scrypt$')).toBe(true);
    expect(verifyResourceSpacePassword('correct horse battery staple', verifier)).toBe(true);
    expect(verifyResourceSpacePassword('wrong password', verifier)).toBe(false);
  });

  it('accepts HTTPS and localhost HTTP URLs but blocks non-local plaintext HTTP', () => {
    expect(validateResourceSpaceUrl('https://evl.resourcespace.com').hostname).toBe(
      'evl.resourcespace.com',
    );
    expect(validateResourceSpaceUrl('http://localhost:8080').protocol).toBe('http:');
    expect(() => validateResourceSpaceUrl('http://resourcespace.example.com')).toThrow(
      'Plain HTTP',
    );
  });

  it('rejects credentials embedded in ResourceSpace URLs', () => {
    expect(() =>
      validateResourceSpaceUrl('https://admin:secret@resourcespace.example.com'),
    ).toThrow('Credentials');
  });

  it('expires live proxy cache entries after their TTL', async () => {
    const cache = new TtlCache<string>(10, 10);
    cache.set('org-a:link-a', 'preview');
    expect(cache.get('org-a:link-a')).toBe('preview');
    await new Promise((resolve) => setTimeout(resolve, 15));
    expect(cache.get('org-a:link-a')).toBeUndefined();
  });

  it('keeps live proxy cache keys isolated between organizations', () => {
    const cache = new TtlCache<string>(60_000, 10);
    cache.set('org-a:link-a', 'a');
    cache.set('org-b:link-a', 'b');
    expect(cache.get('org-a:link-a')).toBe('a');
    expect(cache.get('org-b:link-a')).toBe('b');
  });
});
