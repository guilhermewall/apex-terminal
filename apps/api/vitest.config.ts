import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: false,
    environment: 'node',
    include: ['src/**/*.spec.ts', 'test/unit/**/*.spec.ts'],
    env: parseEnv(readFileSync(join(__dirname, '.env.test'), 'utf8')),
  },
  plugins: [swc.vite({ module: { type: 'es6' } })],
});
