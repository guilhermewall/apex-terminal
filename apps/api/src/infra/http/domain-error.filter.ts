import { ErrorCode, type ErrorResponse } from '@apex/contracts';
import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Injectable,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { PinoLogger } from 'nestjs-pino';
import { isLockTimeout } from '@/infra/database/prisma-errors';
import { DomainErrorHttpException, domainErrorResponse } from './domain-error-http.exception';
import { errorStatusMap } from './error-status.map';

const MESSAGES = {
  [ErrorCode.UNAUTHENTICATED]: 'Autenticação necessária.',
  [ErrorCode.FORBIDDEN_ACTION]: 'Você não tem permissão para esta ação.',
  [ErrorCode.RESOURCE_NOT_FOUND]: 'Recurso não encontrado.',
  [ErrorCode.RATE_LIMITED]: 'Muitas tentativas. Aguarde um instante e tente novamente.',
  [ErrorCode.CONCURRENT_OPERATION]:
    'Outra operação está em andamento neste horário. Tente novamente.',
  [ErrorCode.INTERNAL_ERROR]: 'Erro interno. Tente novamente em instantes.',
  malformed: 'Requisição malformada.',
  invalid: 'Requisição inválida.',
  unsupported: 'Requisição não suportada.',
} as const;

interface Rendered {
  status: number;
  body: unknown;
}

const envelope = (code: ErrorCode, message: string, status = errorStatusMap[code]): Rendered => ({
  status,
  body: { statusCode: status, code, message } satisfies ErrorResponse,
});

/** Erros do body-parser/http-errors (JSON malformado, payload grande) trazem status 4xx e `expose`. */
function clientErrorStatus(error: unknown): number | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  const { status, statusCode, expose } = error as Record<string, unknown>;
  const value = typeof status === 'number' ? status : statusCode;
  return expose === true && typeof value === 'number' && value >= 400 && value < 500
    ? value
    : undefined;
}

/**
 * Filtro global: todo erro sai no formato único `{ statusCode, code, message, fields? }`.
 * Mensagem de erro desconhecido, stack e SQL nunca chegam ao cliente: ficam só no log.
 */
@Catch()
@Injectable()
export class DomainErrorFilter implements ExceptionFilter {
  constructor(private readonly logger: PinoLogger) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request & { id?: unknown }>();
    const { status, body } = this.render(exception, request);
    http.getResponse<Response>().status(status).json(body);
  }

  private render(exception: unknown, request: Request & { id?: unknown }): Rendered {
    if (exception instanceof DomainErrorHttpException) {
      const { status, body } = domainErrorResponse(exception.domainError);
      if (status >= 500) this.logUnexpected(exception.domainError, request);
      return { status, body };
    }

    // HttpException antes de tudo: a mensagem de um 404 carrega o caminho pedido (texto do usuário).
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      if (status >= 500) {
        const response = exception.getResponse();
        // Sondas (/health) devolvem o corpo do próprio contrato, sem reescrita.
        if (status === 503 && typeof response === 'object') return { status, body: response };
        this.logUnexpected(exception, request);
        return envelope(ErrorCode.INTERNAL_ERROR, MESSAGES.INTERNAL_ERROR, status);
      }
      return this.fromClientStatus(status, exception, request);
    }

    const clientStatus = clientErrorStatus(exception);
    if (clientStatus) return this.fromClientStatus(clientStatus, exception, request);

    if (isLockTimeout(exception)) {
      this.logger.warn({ err: exception, requestId: request.id }, 'Lock timeout (55P03)');
      return envelope(ErrorCode.CONCURRENT_OPERATION, MESSAGES.CONCURRENT_OPERATION);
    }

    this.logUnexpected(exception, request);
    return envelope(ErrorCode.INTERNAL_ERROR, MESSAGES.INTERNAL_ERROR);
  }

  /**
   * 4xx que não vieram de um DomainError. O catálogo não tem um código genérico por status, então:
   * 400/413/415 são VALIDATION_ERROR (o 400 de JSON malformado é do spec 8.2); 409 puro é
   * CONCURRENT_OPERATION; 405 e demais 4xx são inesperados (o nosso front não os produz): logam e
   * devolvem o próprio status com INTERNAL_ERROR, nunca com um código de validação que enganaria.
   */
  private fromClientStatus(
    status: number,
    error: unknown,
    request: Request & { id?: unknown },
  ): Rendered {
    switch (status) {
      case 401:
        return envelope(ErrorCode.UNAUTHENTICATED, MESSAGES.UNAUTHENTICATED);
      case 403:
        return envelope(ErrorCode.FORBIDDEN_ACTION, MESSAGES.FORBIDDEN_ACTION);
      // O catálogo não tem um NOT_FOUND genérico: rota inexistente é um recurso inexistente.
      case 404:
        return envelope(ErrorCode.RESOURCE_NOT_FOUND, MESSAGES.RESOURCE_NOT_FOUND);
      case 409:
        return envelope(ErrorCode.CONCURRENT_OPERATION, MESSAGES.CONCURRENT_OPERATION);
      case 429:
        return envelope(ErrorCode.RATE_LIMITED, MESSAGES.RATE_LIMITED);
      case 400:
        return envelope(ErrorCode.VALIDATION_ERROR, MESSAGES.malformed, 400);
      case 413:
      case 415:
        return envelope(ErrorCode.VALIDATION_ERROR, MESSAGES.invalid, status);
      default:
        this.logUnexpected(error, request);
        return envelope(ErrorCode.INTERNAL_ERROR, MESSAGES.unsupported, status);
    }
  }

  private logUnexpected(error: unknown, request: Request & { id?: unknown }): void {
    const context = { requestId: request.id, method: request.method, url: request.url };
    if (isPrismaError(error)) {
      // A mensagem e a stack de um erro do Prisma embutem os argumentos da consulta (nome, CPF e
      // e-mail do passageiro): só nome, código e alvo (colunas/modelo, sem valores) vão ao log.
      this.logger.error({ ...prismaErrorSummary(error), ...context }, 'Erro não tratado');
      return;
    }
    this.logger.error({ err: error, ...context }, 'Erro não tratado');
  }
}

function isPrismaError(error: unknown): error is { name: string } {
  return (
    typeof error === 'object' &&
    error !== null &&
    typeof (error as { name?: unknown }).name === 'string' &&
    (error as { name: string }).name.startsWith('PrismaClient')
  );
}

function prismaErrorSummary(error: { name: string }) {
  const { code, meta } = error as { code?: unknown; meta?: unknown };
  const { target, modelName } = (typeof meta === 'object' && meta !== null ? meta : {}) as {
    target?: unknown;
    modelName?: unknown;
  };
  return {
    errName: error.name,
    code: typeof code === 'string' ? code : undefined,
    target,
    modelName: typeof modelName === 'string' ? modelName : undefined,
  };
}
