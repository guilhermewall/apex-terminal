import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // O lint roda como tarefa própria do turbo (`pnpm lint`), com a config da raiz.
  eslint: { ignoreDuringBuilds: true },
  // O workspace é um monorepo: o rastreio de arquivos do build parte da raiz.
  outputFileTracingRoot: new URL('../..', import.meta.url).pathname,
};

export default nextConfig;
