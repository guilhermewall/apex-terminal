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
  resolve: {
    alias: { '@test': join(__dirname, 'test'), '@': join(__dirname, 'src') },
  },
  plugins: [swc.vite({ swcrc: false, module: { type: 'es6' } })],
});
