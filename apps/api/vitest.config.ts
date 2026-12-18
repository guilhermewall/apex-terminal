import { join } from 'node:path';
import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';
import { loadTestEnv } from './test/support/db-port';

export default defineConfig({
  test: {
    globals: false,
    environment: 'node',
    include: ['src/**/*.spec.ts', 'test/unit/**/*.spec.ts'],
    env: loadTestEnv(__dirname),
  },
  resolve: {
    alias: { '@test': join(__dirname, 'test'), '@': join(__dirname, 'src') },
  },
  plugins: [swc.vite({ swcrc: false, module: { type: 'es6' } })],
});
