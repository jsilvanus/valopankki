import { describe, expect, it } from 'vitest';
import {
  encryptResourceSpaceCredential,
  decryptResourceSpaceCredential,
  hashResourceSpacePassword,
  verifyResourceSpacePassword,
  validateResourceSpaceUrl,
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
});
