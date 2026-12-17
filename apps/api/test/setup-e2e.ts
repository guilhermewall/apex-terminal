import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import { assertTestDatabaseUrls } from './support/assert-test-database-urls';

const ROOT = join(__dirname, '..');

/** globalSetup do Vitest e2e: aplica as migrations no apex_test uma única vez. */
export default function setup(): void {
  const env = parseEnv(readFileSync(join(ROOT, '.env.test'), 'utf8'));
  assertTestDatabaseUrls(env);
  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
    cwd: ROOT,
    // As duas URLs vão explícitas para nunca herdar a do ambiente ou a do apps/api/.env (dev).
    env: { ...process.env, ...env, DATABASE_URL: env.DATABASE_URL, DIRECT_URL: env.DIRECT_URL },
    stdio: 'inherit',
  });
}
