import type { z } from 'zod';
import { envShape } from './env.schema';

type Described = { description?: string };

function describeKey(key: string): { what?: string; how?: string } {
  const shape = envShape as Record<string, Described | undefined>;
  const description = shape[key]?.description;
  if (!description) return {};
  const [what, how] = description.split(' | ');
  return { what, how };
}

const endWithPeriod = (text: string) => (/[.!?]$/.test(text) ? text : `${text}.`);

/**
 * Transforma o erro do Zod em uma mensagem legível: lista TODAS as chaves com
 * problema, o motivo e como resolver. O segundo argumento é o schema usado
 * (as descrições vêm de `envShape`, que é a fonte única).
 */
export function formatEnvError(error: z.ZodError, _schema?: unknown): string {
  const byKey = new Map<string, string[]>();
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? '(raiz)');
    const reason = endWithPeriod(issue.message);
    byKey.set(key, [...(byKey.get(key) ?? []), reason]);
  }

  const blocks = [...byKey.entries()].map(([key, reasons]) => {
    const { what, how } = describeKey(key);
    const lines = [`  • ${key}: ${reasons.join(' ')}`];
    if (what) lines.push(`    O que é: ${endWithPeriod(what)}`);
    if (how) lines.push(`    Como resolver: ${endWithPeriod(how)}`);
    return lines.join('\n');
  });

  return [
    '✖ Configuração inválida da API (apps/api/.env)',
    '',
    blocks.join('\n\n'),
    '',
    'Veja apps/api/.env.example e a seção "Rodando localmente" do README.',
    '',
  ].join('\n');
}
