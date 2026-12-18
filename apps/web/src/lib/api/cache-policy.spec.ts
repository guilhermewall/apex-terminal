import { describe, expect, it } from 'vitest';
import { privateNoStore, publicCache, usesSharedCache } from './cache-policy';

describe('cache-policy', () => {
  it('publicCache usa next.revalidate e tags (60s por padrão)', () => {
    expect(publicCache(['resources'])).toEqual({ next: { revalidate: 60, tags: ['resources'] } });
    expect(publicCache(['a', 'b'], 300)).toEqual({ next: { revalidate: 300, tags: ['a', 'b'] } });
  });

  it('privateNoStore usa cache no-store', () => {
    expect(privateNoStore()).toEqual({ cache: 'no-store' });
  });

  it('usesSharedCache distingue as opções', () => {
    expect(usesSharedCache(publicCache(['x']))).toBe(true);
    expect(usesSharedCache({ cache: 'force-cache' })).toBe(true);
    expect(usesSharedCache({ next: { tags: ['x'] } })).toBe(true);
    expect(usesSharedCache(privateNoStore())).toBe(false);
    expect(usesSharedCache({})).toBe(false);
  });
});
