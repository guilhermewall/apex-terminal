#!/usr/bin/env node
// Cria apps/*/.env a partir de apps/*/.env.example, trocando `__GENERATE__` por
// segredos aleatórios. Nunca sobrescreve um .env existente.
import { randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const PLACEHOLDER = '__GENERATE__';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const appsDir = join(root, 'apps');

// Tamanho do segredo por chave: o que a API exige de mínimo, com folga.
const generators = {
  JWT_SECRET: () => randomBytes(48).toString('base64'),
  REVALIDATE_SECRET: () => randomBytes(16).toString('hex'),
  BFF_SHARED_SECRET: () => randomBytes(48).toString('base64'),
};
const fallback = () => randomBytes(32).toString('base64url');

if (!existsSync(appsDir)) {
  console.log('Nada a fazer: pasta apps/ não encontrada.');
  process.exit(0);
}

let created = 0;
for (const entry of readdirSync(appsDir, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const dir = join(appsDir, entry.name);
  const example = join(dir, '.env.example');
  const target = join(dir, '.env');
  if (!existsSync(example)) continue;

  const shown = relative(root, target);
  if (existsSync(target)) {
    console.log(`• ${shown} já existe, não foi alterado.`);
    continue;
  }

  copyFileSync(example, target);
  const generated = [];
  const content = readFileSync(target, 'utf8')
    .split('\n')
    .map((line) => {
      const match = /^([A-Z0-9_]+)=(.*)$/.exec(line);
      if (!match || !match[2].includes(PLACEHOLDER)) return line;
      generated.push(match[1]);
      return `${match[1]}=${(generators[match[1]] ?? fallback)()}`;
    })
    .join('\n');
  writeFileSync(target, content);
  created += 1;
  console.log(`✔ ${shown} criado a partir de .env.example.`);
  if (generated.length) console.log(`  Segredos gerados: ${generated.join(', ')}.`);
}

if (created === 0) console.log('Tudo certo: nenhum .env novo foi necessário.');
