import { ErrorCode, errorResponseSchema } from '@apex/contracts';
import { applyDecorators } from '@nestjs/common';
import { ApiBody, ApiQuery, ApiResponse, type OpenAPIObject } from '@nestjs/swagger';
import { z } from 'zod';
import { errorDescriptions } from './error-descriptions';
import { errorStatusMap } from './error-status.map';

// O documento é OpenAPI 3.0: o alvo `openapi-3.0` do Zod emite `nullable: true` em vez de
// `type: [..., "null"]` (inválido no 3.0, o Swagger UI mostra "Unknown Type").
// Adaptador de biblioteca: o tipo do Nest não aceita o JSON Schema genérico.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type SwaggerSchema = Record<string, any>;

function jsonSchema(schema: z.ZodType, io: 'input' | 'output'): SwaggerSchema {
  const { $schema: _ignored, ...rest } = z.toJSONSchema(schema, {
    io,
    target: 'openapi-3.0',
    unrepresentable: 'any',
  }) as SwaggerSchema;
  return rest;
}

/** Nome do componente do envelope de erro único (o que o DomainErrorFilter devolve). */
const ERROR_RESPONSE = 'ErrorResponse';
const errorContent = { schema: { $ref: `#/components/schemas/${ERROR_RESPONSE}` } };

/** Registra o envelope de erro (`errorResponseSchema` de @apex/contracts) nos componentes. */
export function addErrorResponseSchema(document: OpenAPIObject): void {
  document.components ??= {};
  document.components.schemas ??= {};
  document.components.schemas[ERROR_RESPONSE] = jsonSchema(errorResponseSchema, 'output');
}

const describeCodes = (codes: readonly ErrorCode[]) =>
  codes.map((code) => `- \`${code}\`: ${errorDescriptions[code]}`).join('\n');

/**
 * Documenta os erros que a rota pode devolver: agrupa os códigos pelo status de
 * `errorStatusMap` (nunca um status escrito à mão por rota) e emite uma resposta por status,
 * com o envelope de erro e a lista de códigos. Chame uma vez por rota, com todos os códigos.
 */
export function ApiDomainErrors(...codes: ErrorCode[]) {
  const byStatus = new Map<number, ErrorCode[]>();
  for (const code of new Set(codes)) {
    const status = errorStatusMap[code];
    byStatus.set(status, [...(byStatus.get(status) ?? []), code]);
  }
  return applyDecorators(
    ...[...byStatus].map(([status, group]) =>
      ApiResponse({
        status,
        description: describeCodes(group),
        content: { 'application/json': errorContent },
      }),
    ),
  );
}

/** Erros do guard JWT, comuns a toda rota autenticada. */
export const AUTH_ERRORS = [ErrorCode.UNAUTHENTICATED, ErrorCode.TOKEN_EXPIRED] as const;

/**
 * Documenta o body com o schema Zod (a validação real é o ZodValidationPipe). Toda rota com
 * corpo JSON também pode receber o 400 do body-parser (JSON malformado), que o filtro global
 * devolve como VALIDATION_ERROR com o próprio status 400, fora do `errorStatusMap`.
 */
export const ApiZodBody = (schema: z.ZodType) =>
  applyDecorators(
    ApiBody({ schema: jsonSchema(schema, 'input') }),
    ApiResponse({
      status: 400,
      description: `- \`${ErrorCode.VALIDATION_ERROR}\`: corpo JSON malformado.`,
      content: { 'application/json': errorContent },
    }),
  );

/** Uma entrada de query para cada propriedade do objeto Zod. */
export function ApiZodQuery(schema: z.ZodType) {
  const json = jsonSchema(schema, 'input');
  const required = new Set<string>(json.required ?? []);
  const properties = (json.properties ?? {}) as Record<string, SwaggerSchema>;
  return applyDecorators(
    ...Object.entries(properties).map(([name, propertySchema]) =>
      ApiQuery({ name, required: required.has(name), schema: propertySchema }),
    ),
  );
}

export const ApiZodResponse = (status: number, schema: z.ZodType) =>
  ApiResponse({ status, schema: jsonSchema(schema, 'output') });

/**
 * Resposta 200 de um stream SSE: `text/event-stream`, com o schema de cada `data:` (JSON).
 * O Swagger UI não consome o stream; o documento serve para o contrato.
 */
export const ApiZodEventStream = (schema: z.ZodType, description: string) =>
  ApiResponse({
    status: 200,
    description,
    content: { 'text/event-stream': { schema: jsonSchema(schema, 'output') } },
  });
