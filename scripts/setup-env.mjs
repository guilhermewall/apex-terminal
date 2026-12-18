#!/usr/bin/env node
// Prepara apps/*/.env a partir de apps/*/.env.example, trocando `__GENERATE__` por segredos
// aleatórios.
//   - .env ausente: é criado a partir do exemplo.
//   - apps/web: JWT_SECRET e BFF_SHARED_SECRET são COPIADOS do apps/api/.env (a API valida os dois
//     e o web precisa dos mesmos valores) e API_URL usa a PORT da API. Por isso a API vai primeiro.
//   - .env existente: nunca é sobrescrito. Só as chaves que o exemplo ganhou depois (e faltam
//     no seu .env) são acrescentadas no fim, sem tocar nos valores que você já tem.
import { randomBytes } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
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

const DEFAULT_DB_PORT = 5433;

/**
 * Porta do Postgres do host: APEX_DB_PORT do ambiente, depois a do .env da raiz (o mesmo que o
 * docker compose lê), depois 5433. Mesma regra do e2e (apps/api/test/support/db-port.ts).
 */
export function readDbPort(rootEnv, processEnv = process.env) {
  const raw = processEnv.APEX_DB_PORT || (rootEnv ? parseEnv(rootEnv).APEX_DB_PORT : '') || '';
  if (raw === '') return DEFAULT_DB_PORT;
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`APEX_DB_PORT inválida ("${raw}"): informe um número entre 1 e 65535.`);
  }
  return port;
}

/** Troca a porta do host nas URLs do banco do exemplo (que usam a 5433 padrão). */
function applyDbPort(line, dbPort) {
  if (!/^(DATABASE_URL|DIRECT_URL)=/.test(line)) return line;
  return line.replace(`localhost:${DEFAULT_DB_PORT}/`, `localhost:${dbPort}/`);
}

/** Conteúdo de um .env novo, copiado do exemplo com os segredos gerados e a porta do banco. */
export function renderEnvFromExample(example, generate = generateSecret, dbPort = DEFAULT_DB_PORT) {
  const generated = [];
  const content = example
    .split('\n')
    .map((raw) => {
      const { line, generatedKey } = fillLine(applyDbPort(raw, dbPort), generate);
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

// Segredos que a API valida e o web precisa repetir com o MESMO valor.
const SHARED_SECRETS = ['JWT_SECRET', 'BFF_SHARED_SECRET', 'REVALIDATE_SECRET'];
const DEFAULT_API_PORT = 3333;

function readKeys(envContent) {
  return envContent === undefined ? {} : parseEnv(envContent);
}

/** Valor de um segredo compartilhado já definido na API (vazio ou placeholder não conta). */
function sharedValue(apiKeys, key) {
  const value = apiKeys[key];
  return value && !value.includes(PLACEHOLDER) ? value : undefined;
}

/** Gerador do web: copia da API o que ela já tem e só gera o que faltar. */
export function webGenerator(apiEnv, generate = generateSecret) {
  const apiKeys = readKeys(apiEnv);
  return (key) => (SHARED_SECRETS.includes(key) && sharedValue(apiKeys, key)) || generate(key);
}

function apiPort(apiKeys) {
  return apiKeys.PORT || DEFAULT_API_PORT;
}

/** Conteúdo de um apps/web/.env novo: segredos copiados da API e API_URL na porta dela. */
export function renderWebEnv(example, apiEnv, generate = generateSecret) {
  const apiKeys = readKeys(apiEnv);
  const { content, generated } = renderEnvFromExample(example, webGenerator(apiEnv, generate));
  return {
    content: content.replace(/^API_URL=.*$/m, `API_URL=http://localhost:${apiPort(apiKeys)}`),
    generated: generated.filter((key) => !sharedValue(apiKeys, key)),
    copied: generated.filter((key) => sharedValue(apiKeys, key)),
  };
}

/**
 * Acrescenta ao .env do web existente as chaves novas do exemplo, com a mesma regra da criação:
 * segredos copiados da API e API_URL na PORT dela. Valores que o usuário já tem não são tocados.
 */
export function mergeWebEnv(example, existing, apiEnv, generate = generateSecret) {
  const apiKeys = readKeys(apiEnv);
  const generated = [];
  const track = webGenerator(apiEnv, generate);
  const { content, added } = mergeMissingKeys(example, existing, (key) => {
    if (SHARED_SECRETS.includes(key) && !sharedValue(apiKeys, key)) generated.push(key);
    return track(key);
  });
  const apiUrl = `http://localhost:${apiPort(apiKeys)}`;
  const fixed = added.includes('API_URL')
    ? // Só a linha acrescentada (depois do texto original) é ajustada.
      existing + content.slice(existing.length).replace(/^API_URL=.*$/m, `API_URL=${apiUrl}`)
    : content;
  return { content: fixed, added, generated };
}

/** Aviso de que segredos do web foram gerados (e não copiados), logo vão divergir dos da API. */
export function divergenceWarning(generatedKeys, webPath = 'apps/web/.env') {
  if (generatedKeys.length === 0) return null;
  return (
    `⚠ ${webPath}: ${generatedKeys.join(', ')} foi gerado, e não copiado, porque o apps/api/.env ` +
    'ainda não tem esse valor. O web ficará com um segredo diferente do da API e a API rejeitará suas chamadas.\n' +
    `  Como corrigir: rode \`pnpm setup\` com o apps/api/.env completo e apague o ${webPath} antes, ` +
    `ou copie o valor de apps/api/.env para ${webPath}.`
  );
}

/** Segredos compartilhados que o .env do web tem com valor diferente do da API. */
export function findSharedSecretMismatches(webEnv, apiEnv) {
  const web = readKeys(webEnv);
  const api = readKeys(apiEnv);
  return SHARED_SECRETS.filter((key) => web[key] && api[key] && web[key] !== api[key]);
}

function run(root) {
  const appsDir = join(root, 'apps');
  if (!existsSync(appsDir)) {
    console.log('Nada a fazer: pasta apps/ não encontrada.');
    return;
  }

  const rootEnvPath = join(root, '.env');
  const dbPort = readDbPort(
    existsSync(rootEnvPath) ? readFileSync(rootEnvPath, 'utf8') : undefined,
  );

  let changed = 0;
  // A API vai primeiro: o .env do web copia dela os segredos compartilhados e a porta.
  const entries = readdirSync(appsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .sort((a, b) => (a.name === 'api' ? -1 : b.name === 'api' ? 1 : a.name.localeCompare(b.name)));
  const apiEnvPath = join(appsDir, 'api', '.env');
  const readApiEnv = () => (existsSync(apiEnvPath) ? readFileSync(apiEnvPath, 'utf8') : '');

  for (const entry of entries) {
    const dir = join(appsDir, entry.name);
    const examplePath = join(dir, '.env.example');
    const target = join(dir, '.env');
    if (!existsSync(examplePath)) continue;

    const shown = relative(root, target);
    const example = readFileSync(examplePath, 'utf8');

    const isWeb = entry.name === 'web';

    if (!existsSync(target)) {
      const { content, generated, copied } = isWeb
        ? renderWebEnv(example, readApiEnv())
        : renderEnvFromExample(example, generateSecret, dbPort);
      writeFileSync(target, content);
      changed += 1;
      console.log(`✔ ${shown} criado a partir de .env.example.`);
      if (copied?.length) console.log(`  Copiados de apps/api/.env: ${copied.join(', ')}.`);
      if (generated.length) console.log(`  Segredos gerados: ${generated.join(', ')}.`);
      if (isWeb) {
        const warning = divergenceWarning(
          generated.filter((key) => SHARED_SECRETS.includes(key)),
          shown,
        );
        if (warning) console.warn(warning);
      }
      if (!isWeb && dbPort !== DEFAULT_DB_PORT)
        console.log(`  Porta do banco: ${dbPort} (APEX_DB_PORT).`);
      continue;
    }

    const existing = readFileSync(target, 'utf8');
    if (isWeb) {
      const mismatched = findSharedSecretMismatches(existing, readApiEnv());
      for (const key of mismatched) {
        console.warn(
          `⚠ ${shown}: ${key} é diferente do apps/api/.env. A API rejeitaria os tokens do web.\n` +
            `  Nada foi sobrescrito: copie o valor de apps/api/.env para ${shown} (ou apague o ${shown} e rode \`pnpm setup\` de novo).`,
        );
      }
    }

    const { content, added, generated } = isWeb
      ? mergeWebEnv(example, existing, readApiEnv())
      : { ...mergeMissingKeys(example, existing), generated: [] };
    const warning = divergenceWarning(generated, shown);
    if (warning) console.warn(warning);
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
