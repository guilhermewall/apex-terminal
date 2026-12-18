import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { lastValueFrom, of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { ValidationDomainError } from '@/core/errors/validation-domain-error';
import { DomainErrorHttpException } from '@/infra/http/domain-error-http.exception';
import { IdempotencyInterceptor } from './idempotency.interceptor';
import { type IdempotencyBegin, IdempotencyStore } from './idempotency.store';

class StubStore extends IdempotencyStore {
  calls: string[] = [];
  constructor(
    private readonly begun: IdempotencyBegin,
    private readonly completeFails = false,
  ) {
    super();
  }
  async begin() {
    return this.begun;
  }
  async complete() {
    this.calls.push('complete');
    if (this.completeFails) throw new Error('banco indisponível');
  }
  async release() {
    this.calls.push('release');
  }
}

const body = {
  slotId: '7b0d3f6e-1c7a-4e0e-9a3b-1f2d3c4b5a69',
  partySize: 2,
  passenger: { fullName: 'Maria Souza', document: '52998224725', email: 'maria@example.com' },
};

function contextWith(): ExecutionContext {
  const request = {
    headers: { 'idempotency-key': 'chave-de-teste-0001' },
    user: { userId: 'u1' },
    body,
  };
  return {
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => ({ setHeader: vi.fn() }),
    }),
    getHandler: () => function handler() {},
  } as unknown as ExecutionContext;
}

describe('IdempotencyInterceptor', () => {
  const claim: IdempotencyBegin = { state: 'new', claimedAt: new Date() };

  it('falha ao guardar um 4xx: loga e relança o erro de domínio ORIGINAL (o cliente continua vendo o 4xx)', async () => {
    const store = new StubStore(claim, true);
    const sut = new IdempotencyInterceptor(store);
    const original = new DomainErrorHttpException(
      new ValidationDomainError('Dados inválidos.', []),
    );
    const next: CallHandler = { handle: () => throwError(() => original) };

    await expect(lastValueFrom(sut.intercept(contextWith(), next) as never)).rejects.toBe(original);
    expect(store.calls).toEqual(['complete']);
  });

  it('falha ao guardar o sucesso: o cliente ainda recebe a resposta', async () => {
    const store = new StubStore(claim, true);
    const sut = new IdempotencyInterceptor(store);
    const next: CallHandler = { handle: () => of({ id: 'r1' }) };

    const result = await lastValueFrom(sut.intercept(contextWith(), next) as never);

    expect(result).toEqual({ id: 'r1' });
  });

  it('erro inesperado libera a chave e relança', async () => {
    const store = new StubStore(claim);
    const sut = new IdempotencyInterceptor(store);
    const boom = new Error('boom');
    const next: CallHandler = { handle: () => throwError(() => boom) };

    await expect(lastValueFrom(sut.intercept(contextWith(), next) as never)).rejects.toBe(boom);
    expect(store.calls).toEqual(['release']);
  });
});
