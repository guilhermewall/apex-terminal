import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';

const ROOT = join(__dirname, '..');

/** globalSetup do Vitest e2e: aplica as migrations no apex_test uma única vez. */
export default function setup(): void {
  const env = parseEnv(readFileSync(join(ROOT, '.env.test'), 'utf8'));
  const url = env.DATABASE_URL ?? '';
  if (!/\/apex_test(\?|$)/.test(url)) {
    throw new Error(`e2e só roda contra o banco apex_test; DATABASE_URL de teste: ${url}`);
  }
  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
    cwd: ROOT,
    env: { ...process.env, ...env },
    stdio: 'inherit',
  });
}
