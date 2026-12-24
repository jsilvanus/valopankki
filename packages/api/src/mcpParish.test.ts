import { describe, it, expect } from 'vitest';
import { resolveParishSlug } from './mcp/http.js';

// Issue 26, point 6: the MCP connector stores the parish in lower case, whatever the group name's
// casing, so no second, upper-case organization is created.
describe('MCP parish slug', () => {
  it('lowercases the parish taken from a group name', () => {
    expect(resolveParishSlug(undefined, [{ parish: 'Riihimaki' }])).toBe('riihimaki');
  });

  it('lowercases the x-parish-slug header', () => {
    expect(resolveParishSlug('Kuopio', [])).toBe('kuopio');
  });

  it('falls back to riihimaki when there is no parish at all', () => {
    expect(resolveParishSlug(undefined, [{ parish: null }])).toBe('riihimaki');
  });
});
