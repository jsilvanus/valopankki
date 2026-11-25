import { describe, it, expect } from 'vitest';
import { APP_NAME } from './index.js';

describe('Shared Package', () => {
  it('exports APP_NAME correctly', () => {
    expect(APP_NAME).toBe('Valopankki');
  });
});
