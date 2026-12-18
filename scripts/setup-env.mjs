#!/usr/bin/env node
// Prepara apps/*/.env a partir de apps/*/.env.example, trocando `__GENERATE__` por segredos
// aleatórios.
//   - .env ausente: é criado a partir do exemplo.
//   - .env existente: nunca é sobrescrito. Só as chaves que o exemplo ganhou depois (e faltam
//     no seu .env) são acrescentadas no fim, sem tocar nos valores que você já tem.
import { randomBytes } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const PLACEHOLDER = '__GENERATE__';
const KEY_LINE = /^([A-Z0-9_]+)=(.*)$/;

// Tamanho do segredo por chave: o que a API exige de mínimo, com folga.
const generators = {
  JWT_SECRET: () => randomBytes(48).toString('base64'),
  REVALIDATE_SECRET: () => randomBytes(16).toString('hex'),
  BFF_SHARED_SECRET: () => randomBytes(48).toString('base64'),
};
const fallback = () => randomBytes(32).toString('base64url');

/** Gera o segredo de uma chave (o tamanho depende do que a API exige dela). */
export function generateSecret(key) {
  return (generators[key] ?? fallback)();
}

/** Troca `__GENERATE__` pelo segredo da chave; devolve a linha final e se houve troca. */
function fillLine(line, generate) {
  const match = KEY_LINE.exec(line);
  if (!match || !match[2].includes(PLACEHOLDER)) return { line, generatedKey: null };
  return { line: `${match[1]}=${generate(match[1])}`, generatedKey: match[1] };
}

/** Conteúdo de um .env novo, copiado do exemplo com os segredos gerados. */
export function renderEnvFromExample(example, generate = generateSecret) {
  const generated = [];
  const content = example
    .split('\n')
    .map((raw) => {
      const { line, generatedKey } = fillLine(raw, generate);
      if (generatedKey) generated.push(generatedKey);
      return line;
    })
    .join('\n');
  return { content, generated };
}

/**
 * Acrescenta ao .env existente as chaves do exemplo que ele não tem, com o comentário que as
 * descreve. Chave presente (mesmo vazia) é do usuário e não é tocada; o texto existente fica
 * idêntico, só ganha o bloco no fim.
 */
export function mergeMissingKeys(example, existing, generate = generateSecret) {
  const present = new Set(
    existing
      .split('\n')
      .map((line) => KEY_LINE.exec(line)?.[1])
      .filter(Boolean),
  );

  const added = [];
  const blocks = [];
  let comments = [];
  for (const raw of example.split('\n')) {
    if (raw.startsWith('#')) {
      comments.push(raw);
      continue;
    }
    const key = KEY_LINE.exec(raw)?.[1];
    if (key && !present.has(key)) {
      added.push(key);
      blocks.push([...comments, fillLine(raw, generate).line].join('\n'));
    }
    // Comentário vale para as linhas logo abaixo; uma linha em branco ou uma chave o encerra.
    // (Um comentário que descreve um grupo vai junto só com a primeira chave do grupo.)
    comments = [];
  }

  if (added.length === 0) return { content: existing, added };
  const separator = existing === '' || existing.endsWith('\n') ? '' : '\n';
  const header = '# Acrescentadas pelo `pnpm setup` (chaves novas do .env.example).';
  return {
    content: `${existing}${separator}\n${header}\n${blocks.join('\n')}\n`,
    added,
  };
}

function run(root) {
  const appsDir = join(root, 'apps');
  if (!existsSync(appsDir)) {
    console.log('Nada a fazer: pasta apps/ não encontrada.');
    return;
  }

  let changed = 0;
  for (const entry of readdirSync(appsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const dir = join(appsDir, entry.name);
    const examplePath = join(dir, '.env.example');
    const target = join(dir, '.env');
    if (!existsSync(examplePath)) continue;

    const shown = relative(root, target);
    const example = readFileSync(examplePath, 'utf8');

    if (!existsSync(target)) {
      const { content, generated } = renderEnvFromExample(example);
      writeFileSync(target, content);
      changed += 1;
      console.log(`✔ ${shown} criado a partir de .env.example.`);
      if (generated.length) console.log(`  Segredos gerados: ${generated.join(', ')}.`);
      continue;
    }

    const { content, added } = mergeMissingKeys(example, readFileSync(target, 'utf8'));
    if (added.length === 0) {
      console.log(`• ${shown} já existe e está completo, não foi alterado.`);
      continue;
    }
    writeFileSync(target, content);
    changed += 1;
    console.log(
      `✔ ${shown}: ${added.length} chave(s) nova(s) acrescentada(s): ${added.join(', ')}.`,
    );
    console.log('  Os valores que você já tinha não foram alterados.');
  }

  if (changed === 0) console.log('Tudo certo: nenhum .env precisou de mudança.');
}

// Só executa quando chamado direto (`pnpm setup`); importar o módulo (nos testes) não faz nada.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run(join(dirname(fileURLToPath(import.meta.url)), '..'));
}
