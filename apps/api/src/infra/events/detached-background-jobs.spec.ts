import { describe, expect, it, vi } from 'vitest';
import { DetachedBackgroundJobs } from './detached-background-jobs';

function setup() {
  const logger = { error: vi.fn() };
  return { logger, jobs: new DetachedBackgroundJobs(logger) };
}

/** Promessa controlada de fora, para segurar um job no meio. */
function deferred() {
  let resolve!: () => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('DetachedBackgroundJobs', () => {
  it('run devolve na hora, sem esperar o job', () => {
    const { jobs } = setup();
    const never = vi.fn(() => new Promise<void>(() => undefined));

    expect(jobs.run('nunca-termina', never)).toBeUndefined();
    expect(never).toHaveBeenCalledTimes(1);
  });

  it('drain espera todos os jobs pendentes', async () => {
    const { jobs } = setup();
    const a = deferred();
    const b = deferred();
    const done: string[] = [];
    jobs.run('a', () => a.promise.then(() => void done.push('a')));
    jobs.run('b', () => b.promise.then(() => void done.push('b')));

    let drained = false;
    const draining = jobs.drain().then(() => (drained = true));
    a.resolve();
    await Promise.resolve();
    expect(drained).toBe(false);
    b.resolve();
    await draining;

    expect(done.sort()).toEqual(['a', 'b']);
    expect(drained).toBe(true);
  });

  it('drain também espera jobs agendados por outro job enquanto drena', async () => {
    const { jobs } = setup();
    const inner = vi.fn(async () => undefined);
    jobs.run('externo', async () => {
      await Promise.resolve();
      jobs.run('interno', inner);
    });

    await jobs.drain();

    expect(inner).toHaveBeenCalledTimes(1);
  });

  it('drain sem jobs resolve na hora', async () => {
    const { jobs } = setup();
    await expect(jobs.drain()).resolves.toBeUndefined();
  });

  it('falha do job é logada com o rótulo, nome, código e status, sem a mensagem; drain não rejeita', async () => {
    const { jobs, logger } = setup();
    const error = Object.assign(new Error('falha ao enviar para maria@example.com'), {
      name: 'MailerError',
      code: 'ECONNRESET',
      status: 503,
    });
    jobs.run('send-reservation-email', () => Promise.reject(error));

    await expect(jobs.drain()).resolves.toBeUndefined();

    expect(logger.error).toHaveBeenCalledExactlyOnceWith(
      { job: 'send-reservation-email', errName: 'MailerError', errCode: 'ECONNRESET', status: 503 },
      'Falha em trabalho em segundo plano',
    );
    expect(JSON.stringify(logger.error.mock.calls)).not.toContain('maria@example.com');
  });

  it('job que lança de forma síncrona também vira log, sem derrubar quem chamou run', async () => {
    const { jobs, logger } = setup();

    expect(() =>
      jobs.run('sincrono', () => {
        throw new TypeError('boom');
      }),
    ).not.toThrow();
    await jobs.drain();

    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ job: 'sincrono', errName: 'TypeError' }),
      'Falha em trabalho em segundo plano',
    );
  });

  it('um job que terminou sai da lista de pendentes', async () => {
    const { jobs } = setup();
    jobs.run('rapido', async () => undefined);
    await jobs.drain();

    expect(jobs.pendingCount()).toBe(0);
  });

  it('onModuleDestroy drena', async () => {
    const { jobs } = setup();
    const d = deferred();
    let finished = false;
    jobs.run('lento', () => d.promise.then(() => void (finished = true)));

    const destroying = jobs.onModuleDestroy();
    d.resolve();
    await destroying;

    expect(finished).toBe(true);
  });
});
