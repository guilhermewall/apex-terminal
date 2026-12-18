import { createHash } from 'node:crypto';
import { createReservationBody } from '@apex/contracts';
import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  Logger,
  type NestInterceptor,
} from '@nestjs/common';
import { HTTP_CODE_METADATA } from '@nestjs/common/constants';
import type { Request, Response } from 'express';
import { defer, from, lastValueFrom, type Observable } from 'rxjs';
import { ValidationDomainError } from '@/core/errors/validation-domain-error';
import {
  DomainErrorHttpException,
  domainErrorResponse,
} from '@/infra/http/domain-error-http.exception';
import type { RequestWithUser } from '@/infra/http/auth/current-user.decorator';
import { canonicalJson } from './canonical-json';
import {
  ConcurrentOperationError,
  IdempotencyKeyReusedError,
  ReplayedDomainError,
} from './idempotency.errors';
import { type IdempotencyClaim, IdempotencyStore } from './idempotency.store';

export const IDEMPOTENCY_KEY_HEADER = 'Idempotency-Key';
export const IDEMPOTENT_REPLAYED_HEADER = 'Idempotent-Replayed';
const KEY_FORMAT = /^[A-Za-z0-9_-]{8,128}$/;
/** Espera por uma execução paralela da mesma chave: sonda a cada 100 ms, até 3 s. */
const POLL_INTERVAL_MS = 100;
const POLL_TIMEOUT_MS = 3_000;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Idempotência de `POST /reservations` (header `Idempotency-Key` opcional).
 *
 * Ordem no Nest: guards (JWT e Roles) → este interceptor → pipes → handler. Por isso um VIEWER
 * com chave recebe 403 sem nada guardado. Os pipes ainda não rodaram aqui, então o corpo é
 * validado de novo com o mesmo schema só para calcular o hash do corpo VALIDADO (`trim`, tipos);
 * se for inválido, segue sem idempotência e o pipe responde o 422 (nada é guardado).
 *
 * - corpo igual (JSON canônico, ordem das chaves não importa) → replay, com `Idempotent-Replayed: true`;
 * - corpo diferente → 422 IDEMPOTENCY_KEY_REUSED;
 * - execução em andamento → espera até 3 s e devolve o replay; senão 409 CONCURRENT_OPERATION;
 * - sucesso e erro de domínio 4xx (determinísticos) são guardados; 5xx ou exceção inesperada
 *   liberam a chave para o cliente tentar de novo.
 *
 * Limite conhecido: se o processo cair entre o commit da reserva e o `complete`, a chave fica
 * `in_progress` e só é reaproveitada após 60 s (uma nova tentativa nessa janela pode duplicar).
 */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  private readonly logger = new Logger(IdempotencyInterceptor.name);

  constructor(private readonly store: IdempotencyStore) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest<Request & RequestWithUser>();
    const response = http.getResponse<Response>();

    const rawKey = request.headers[IDEMPOTENCY_KEY_HEADER.toLowerCase()];
    if (rawKey === undefined) return next.handle();
    const key = Array.isArray(rawKey) ? rawKey.join(',') : rawKey;
    if (!KEY_FORMAT.test(key)) {
      throw new DomainErrorHttpException(
        new ValidationDomainError('Dados inválidos.', [
          {
            field: IDEMPOTENCY_KEY_HEADER,
            message: 'Use de 8 a 128 caracteres: letras, números, hífen ou sublinhado.',
          },
        ]),
      );
    }

    const user = request.user;
    const parsed = createReservationBody.safeParse(request.body);
    if (!user || !parsed.success) return next.handle();

    const successStatus: number =
      Reflect.getMetadata(HTTP_CODE_METADATA, context.getHandler()) ?? 201;
    const hash = createHash('sha256').update(canonicalJson(parsed.data)).digest('hex');

    return defer(() => from(this.run(user.userId, key, hash, successStatus, response, next)));
  }

  private async run(
    userId: string,
    key: string,
    hash: string,
    successStatus: number,
    response: Response,
    next: CallHandler,
  ): Promise<unknown> {
    const deadline = Date.now() + POLL_TIMEOUT_MS;
    for (;;) {
      const begun = await this.store.begin(userId, key, hash);
      switch (begun.state) {
        case 'new':
          return this.execute(
            userId,
            key,
            { requestHash: hash, claimedAt: begun.claimedAt },
            successStatus,
            next,
          );
        case 'replay': {
          response.setHeader(IDEMPOTENT_REPLAYED_HEADER, 'true');
          if (begun.status < 400) return begun.body;
          const stored = begun.body as {
            code: ConstructorParameters<typeof ReplayedDomainError>[0];
            message: string;
            fields?: { field: string; message: string }[];
          };
          throw new DomainErrorHttpException(
            new ReplayedDomainError(stored.code, stored.message, stored.fields),
          );
        }
        case 'conflict':
          throw new DomainErrorHttpException(new IdempotencyKeyReusedError());
        case 'in_progress':
          if (Date.now() >= deadline) {
            throw new DomainErrorHttpException(new ConcurrentOperationError());
          }
          await sleep(POLL_INTERVAL_MS);
      }
    }
  }

  private async execute(
    userId: string,
    key: string,
    claim: IdempotencyClaim,
    successStatus: number,
    next: CallHandler,
  ): Promise<unknown> {
    let body: unknown;
    try {
      body = await lastValueFrom(next.handle());
    } catch (error) {
      if (error instanceof DomainErrorHttpException) {
        const { status, body: errorBody } = domainErrorResponse(error.domainError);
        if (status < 500) {
          // O cliente continua vendo o 4xx mesmo que guardar a resposta falhe: a chave só fica
          // in_progress até vencer (60 s).
          await this.store.complete(userId, key, claim, status, errorBody).catch((storeError) => {
            this.logger.error({ err: storeError, key }, 'Falha ao guardar o erro idempotente');
          });
          throw error;
        }
      }
      await this.store.release(userId, key, claim);
      throw error;
    }

    try {
      await this.store.complete(userId, key, claim, successStatus, body);
    } catch (error) {
      // A reserva já foi criada: o cliente recebe o sucesso. A chave fica in_progress até vencer (60 s).
      this.logger.error({ err: error, key }, 'Falha ao guardar a resposta idempotente');
    }
    return body;
  }
}
