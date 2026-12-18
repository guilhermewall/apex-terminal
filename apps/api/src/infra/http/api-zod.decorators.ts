import { applyDecorators } from '@nestjs/common';
import { ApiBody, ApiQuery, ApiResponse } from '@nestjs/swagger';
import { z } from 'zod';

// O Swagger do Nest espera um SchemaObject do OpenAPI 3; o JSON Schema do Zod é compatível na prática.
// Adaptador de biblioteca: o tipo do Nest não aceita o JSON Schema genérico.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type SwaggerSchema = Record<string, any>;

function jsonSchema(schema: z.ZodType, io: 'input' | 'output'): SwaggerSchema {
  const { $schema: _ignored, ...rest } = z.toJSONSchema(schema, {
    io,
    target: 'draft-7',
    unrepresentable: 'any',
  }) as SwaggerSchema;
  return rest;
}

/** Documenta o body com o schema Zod (a validação real é o ZodValidationPipe). */
export const ApiZodBody = (schema: z.ZodType) => ApiBody({ schema: jsonSchema(schema, 'input') });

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
