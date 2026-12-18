import type { ArgumentsHost } from '@nestjs/common';
import type { PinoLogger } from 'nestjs-pino';
import { describe, expect, it, vi } from 'vitest';
import { DomainErrorFilter } from './domain-error.filter';

function run(exception: unknown) {
  const logger = { error: vi.fn(), warn: vi.fn() };
  const json = vi.fn();
  const status = vi.fn(() => ({ json }));
  const host = {
    switchToHttp: () => ({
      getRequest: () => ({ id: 'req-42', method: 'GET', url: '/x' }),
      getResponse: () => ({ status }),
    }),
  } as unknown as ArgumentsHost;
  new DomainErrorFilter(logger as unknown as PinoLogger).catch(exception, host);
  return { logger, status, json };
}

describe('DomainErrorFilter', () => {
  it('erro desconhecido: loga com o request id e responde 500 sem o texto do erro', () => {
    const error = new Error('SELECT secret FROM users');
    const { logger, status, json } = run(error);

    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(logger.error.mock.calls[0]![0]).toMatchObject({ err: error, requestId: 'req-42' });
    expect(status).toHaveBeenCalledWith(500);
    expect(JSON.stringify(json.mock.calls[0])).not.toContain('SELECT');
  });

  it('lock timeout: 409 e log de aviso, sem log de erro', () => {
    const { logger, status } = run(
      Object.assign(new Error('PostgresError { code: "55P03" }'), {
        name: 'PrismaClientUnknownRequestError',
      }),
    );
    expect(status).toHaveBeenCalledWith(409);
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('erro do Prisma: loga só nome, código e alvo, sem mensagem nem stack (a mensagem leva os dados da consulta)', () => {
    const error = Object.assign(
      new Error(
        'Invalid `create()`: passengerName: "Maria Silva", passengerDocument: "123.456.789-09"',
      ),
      {
        name: 'PrismaClientValidationError',
        code: 'P2002',
        meta: { target: ['slotId'], modelName: 'Reservation', value: '123.456.789-09' },
      },
    );
    const { logger, status } = run(error);

    expect(status).toHaveBeenCalledWith(500);
    expect(logger.error).toHaveBeenCalledTimes(1);
    const [fields, message] = logger.error.mock.calls[0]!;
    expect(fields).toEqual({
      errName: 'PrismaClientValidationError',
      code: 'P2002',
      target: ['slotId'],
      modelName: 'Reservation',
      requestId: 'req-42',
      method: 'GET',
      url: '/x',
    });
    const logged = JSON.stringify([fields, message]);
    expect(logged).not.toContain('123.456.789-09');
    expect(logged).not.toContain('Maria Silva');
  });
});
