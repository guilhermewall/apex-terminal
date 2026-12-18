import { Writable } from 'node:stream';
import pino from 'pino';
import { describe, expect, it } from 'vitest';
import { logPostCommitFailure } from './post-commit-failure-log';

function capture() {
  const lines: string[] = [];
  const destination = new Writable({
    write(chunk: Buffer, _encoding, done) {
      lines.push(chunk.toString());
      done();
    },
  });
  const logger = pino({}, destination);
  return { lines, logger };
}

describe('logPostCommitFailure', () => {
  it('loga evento, handler, nome e código do erro no topo, sem a mensagem do erro', () => {
    const { lines, logger } = capture();
    const error = Object.assign(new Error('falha ao enviar para maria.silva@example.com'), {
      name: 'MailerError',
      code: 'ECONNRESET',
    });

    logPostCommitFailure(
      { error: (obj, message) => logger.error(obj, message) },
      'Falha em handler de evento pós-commit',
      { event: 'reservation.confirmed', handler: 'SendEmailHandler', aggregateId: 'abc', error },
    );

    expect(lines).toHaveLength(1);
    const entry = JSON.parse(lines[0]!) as Record<string, unknown>;
    expect(entry).toMatchObject({
      msg: 'Falha em handler de evento pós-commit',
      event: 'reservation.confirmed',
      handler: 'SendEmailHandler',
      errName: 'MailerError',
      errCode: 'ECONNRESET',
    });
    expect(lines[0]).not.toMatch(/@|maria\.silva|falha ao enviar/);
    expect(entry).not.toHaveProperty('meta');
  });

  it('tolera erro que não é objeto', () => {
    const { lines, logger } = capture();

    logPostCommitFailure({ error: (o, m) => logger.error(o, m) }, 'x', { error: 'texto' });

    expect(JSON.parse(lines[0]!)).toMatchObject({ msg: 'x' });
  });
});
