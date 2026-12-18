import { describe, expect, it } from 'vitest';
import { isSameOrigin } from './same-origin';

const headers = (init: Record<string, string>) => new Headers(init);

describe('isSameOrigin (rotas do BFF que mutam: as Server Actions tinham a checagem do Next)', () => {
  it('Sec-Fetch-Site same-origin: aceita', () => {
    expect(isSameOrigin(headers({ 'sec-fetch-site': 'same-origin', host: 'web.test' }))).toBe(true);
  });

  it('Sec-Fetch-Site de outro site ou "none": recusa, mesmo com Origin igual', () => {
    for (const site of ['cross-site', 'same-site', 'none']) {
      expect(
        isSameOrigin(
          headers({ 'sec-fetch-site': site, origin: 'http://web.test', host: 'web.test' }),
        ),
      ).toBe(false);
    }
  });

  it('sem Sec-Fetch-Site: Origin com o mesmo host (ou x-forwarded-host do proxy) aceita', () => {
    expect(isSameOrigin(headers({ origin: 'http://web.test', host: 'web.test' }))).toBe(true);
    expect(
      isSameOrigin(
        headers({
          origin: 'https://apex.example',
          host: 'internal:3000',
          'x-forwarded-host': 'apex.example',
        }),
      ),
    ).toBe(true);
  });

  it('Origin de outro host, Origin inválido ou nenhum dos dois: recusa', () => {
    expect(isSameOrigin(headers({ origin: 'http://evil.test', host: 'web.test' }))).toBe(false);
    expect(isSameOrigin(headers({ origin: 'null', host: 'web.test' }))).toBe(false);
    expect(isSameOrigin(headers({ host: 'web.test' }))).toBe(false);
  });
});
