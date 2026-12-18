import { createServer, get } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Writable } from 'node:stream';
import pino from 'pino';
import pinoHttp from 'pino-http';
import { describe, expect, it } from 'vitest';
import { LOG_REDACT_PATHS, redactUrl, serializeRequest } from './logging-options';

describe('redactUrl', () => {
  it.each([
    ['/events/stream?ticket=abc123', '/events/stream?ticket=[REDACTED]'],
    ['/events/stream?x=1&ticket=abc&y=2', '/events/stream?x=1&ticket=[REDACTED]&y=2'],
    ['/events/stream?ticket=a&ticket=b', '/events/stream?ticket=[REDACTED]&ticket=[REDACTED]'],
    ['/events/stream?ticket=', '/events/stream?ticket=[REDACTED]'],
  ])('esconde o ticket em %s', (url, expected) => {
    expect(redactUrl(url)).toBe(expected);
  });

  it.each(['/slots?date=2026-12-18', '/events/stream', '/x?myticket=1'])(
    'não mexe em %s',
    (url) => {
      expect(redactUrl(url)).toBe(url);
    },
  );
});

describe('serializeRequest', () => {
  it('troca a url do request serializado, sem tocar no resto', () => {
    const req = { id: '1', method: 'GET', url: '/events/stream?ticket=segredo', headers: {} };
    expect(serializeRequest(req)).toEqual({ ...req, url: '/events/stream?ticket=[REDACTED]' });
  });

  it('com o redact do pino, nem url nem query levam o ticket ao log', () => {
    let line = '';
    const sink = new Writable({
      write(chunk, _enc, done) {
        line += String(chunk);
        done();
      },
    });
    const logger = pino({ redact: LOG_REDACT_PATHS, serializers: { req: serializeRequest } }, sink);

    logger.info({
      req: { url: '/events/stream?ticket=segredo', query: { ticket: 'segredo' }, headers: {} },
    });

    expect(line).not.toContain('segredo');
  });

  it('no pino-http real, a linha de acesso sai com `ticket=[REDACTED]`', async () => {
    let out = '';
    const sink = new Writable({
      write(chunk, _enc, done) {
        out += String(chunk);
        done();
      },
    });
    const middleware = pinoHttp(
      { redact: LOG_REDACT_PATHS, serializers: { req: serializeRequest } },
      sink,
    );
    const server = createServer((req, res) => {
      middleware(req, res);
      res.end('ok');
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    try {
      await new Promise((resolve) =>
        get(`http://127.0.0.1:${port}/events/stream?ticket=segredo`, (res) => {
          res.resume();
          res.on('end', resolve);
        }),
      );
      await new Promise((resolve) => setImmediate(resolve));
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }

    expect(out).toContain('/events/stream?ticket=[REDACTED]');
    expect(out).not.toContain('segredo');
  });
});
