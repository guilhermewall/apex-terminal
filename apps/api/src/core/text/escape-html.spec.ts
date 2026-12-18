import { describe, expect, it } from 'vitest';
import { escapeHtml } from './escape-html';

describe('escapeHtml', () => {
  it('neutraliza tags, aspas e e-comercial', () => {
    expect(escapeHtml(`<script>alert("x")</script>`)).toBe(
      '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;',
    );
    expect(escapeHtml(`Tom & Jerry's`)).toBe('Tom &amp; Jerry&#39;s');
  });

  it('escapa o e-comercial primeiro, sem duplo escape', () => {
    expect(escapeHtml('&lt;')).toBe('&amp;lt;');
  });

  it('mantém texto comum e acentos', () => {
    expect(escapeHtml('Salão VIP São João')).toBe('Salão VIP São João');
  });
});
