import { type ArgumentMetadata, Injectable, type PipeTransform } from '@nestjs/common';
import { z } from 'zod';
import { ValidationDomainError } from '@/core/errors/validation-domain-error';
import { DomainErrorHttpException } from './domain-error-http.exception';

// Mensagens que os schemas não definem saem em português, nunca no inglês padrão do Zod.
z.config(z.locales.pt());

/**
 * Valida body, query ou param com um schema do `@apex/contracts` e devolve o valor parseado
 * (com coerção e defaults). Falha vira 422 VALIDATION_ERROR com `fields`. Em `@Param('id')`
 * e `@Body('x')` o nome do parâmetro entra como prefixo do `field`.
 */
@Injectable()
export class ZodValidationPipe<T extends z.ZodType> implements PipeTransform {
  constructor(private readonly schema: T) {}

  transform(value: unknown, metadata?: ArgumentMetadata): z.output<T> {
    const result = this.schema.safeParse(value);
    if (result.success) return result.data;

    const prefix = metadata?.data ? [metadata.data] : [];
    const fields = result.error.issues.map((issue) => ({
      field: [...prefix, ...issue.path].join('.'),
      message: issue.message,
    }));
    throw new DomainErrorHttpException(new ValidationDomainError('Dados inválidos.', fields));
  }
}
