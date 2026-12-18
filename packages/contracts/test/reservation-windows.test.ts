import { describe, expect, it } from 'vitest';
import { CANCELLATION_DEADLINE_MS, CHECK_IN_OPENS_BEFORE_MS } from '../src';

describe('reservation windows', () => {
  it('cancelamento fecha 4 h antes do início (R2)', () => {
    expect(CANCELLATION_DEADLINE_MS).toBe(4 * 60 * 60 * 1000);
  });
  it('check-in abre 2 h antes do início (R3)', () => {
    expect(CHECK_IN_OPENS_BEFORE_MS).toBe(2 * 60 * 60 * 1000);
  });
});
