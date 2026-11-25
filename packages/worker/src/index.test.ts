import { describe, it, expect } from 'vitest';
import { WORKER_NAME } from './index.js';

describe('Worker Package', () => {
  it('exports WORKER_NAME correctly', () => {
    expect(WORKER_NAME).toBe('valopankki-worker');
  });
});
