import { describe, expect, it } from 'vitest';
import { decideDisposition, readAttempts } from './retry-policy.js';

describe('retry policy', () => {
  it('retries twice and then dead-letters', () => {
    expect(decideDisposition(1)).toBe('retry');
    expect(decideDisposition(2)).toBe('retry');
    expect(decideDisposition(3)).toBe('dead');
  });

  it('treats a missing header as the first attempt', () => {
    expect(readAttempts(undefined)).toBe(1);
    expect(readAttempts({ 'x-attempts': '2' })).toBe(2);
  });
});
