import { Writable } from 'node:stream';
import pino from 'pino';
import { describe, expect, it } from 'vitest';
import { LOG_REDACT_PATHS, resolveRequestId } from './logging-options';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const run = (header: string | string[] | undefined) => {
  const headers: Record<string, string> = {};
  const id = resolveRequestId(
    { headers: { 'x-request-id': header } } as never,
    { setHeader: (k: string, v: string) => (headers[k] = v) } as never,
  );
  return { id, headers };
};

describe('resolveRequestId', () => {
  it.each(['abc-123_X', 'a'.repeat(64), '0b7e5c34-6f3c-4a43-9f75-2f1d5b7b7c11'])(
    'aceita %s',
    (value) => {
      const { id, headers } = run(value);
      expect(id).toBe(value);
      expect(headers['x-request-id']).toBe(value);
    },
  );

  it.each([
    ['com espaço', 'a b'],
    ['com quebra de linha (log injection)', 'abc\nINFO fake'],
    ['com tag', '<script>x</script>'],
    ['longo demais', 'a'.repeat(65)],
    ['vazio', ''],
    ['ausente', undefined],
  ])('gera UUID quando o valor é %s', (_label, value) => {
    const { id, headers } = run(value);
    expect(id).toMatch(UUID);
    expect(headers['x-request-id']).toBe(id);
  });

  it('usa o primeiro valor quando o header vem repetido', () => {
    expect(run(['abc', 'def']).id).toBe('abc');
  });
});

describe('LOG_REDACT_PATHS', () => {
  it('remove authorization, cookie e set-cookie do log', () => {
    const lines: string[] = [];
    const sink = new Writable({
      write(chunk, _enc, cb) {
        lines.push(String(chunk));
        cb();
      },
    });
    const logger = pino({ redact: LOG_REDACT_PATHS }, sink);
    logger.info({
      req: {
        headers: {
          authorization: 'Bearer SEGREDO',
          cookie: 'sid=SEGREDO',
          'x-apex-bff-secret': 'SEGREDO',
          host: 'x',
        },
      },
      res: { headers: { 'set-cookie': ['sid=SEGREDO'] } },
    });
    const out = lines.join('');
    expect(out).not.toContain('SEGREDO');
    expect(out).toContain('[Redacted]');
    expect(out).toContain('"host":"x"');
  });
});
