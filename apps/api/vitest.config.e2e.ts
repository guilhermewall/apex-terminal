import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: false,
    environment: 'node',
    include: ['test/integration/**/*.e2e-spec.ts'],
    // Banco compartilhado: um arquivo por vez. O globalSetup aplica as migrations no apex_test.
    fileParallelism: false,
    globalSetup: ['test/setup-e2e.ts'],
    testTimeout: 20_000,
    hookTimeout: 30_000,
    passWithNoTests: true,
    env: parseEnv(readFileSync(join(__dirname, '.env.test'), 'utf8')),
  },
  resolve: {
    alias: { '@test': join(__dirname, 'test'), '@': join(__dirname, 'src') },
  },
  plugins: [swc.vite({ swcrc: false, module: { type: 'es6' } })],
});
