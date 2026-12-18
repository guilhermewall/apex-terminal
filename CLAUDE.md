# Apex Terminal: guia para agentes

Teste técnico sênior (TBTG): sistema de reservas de um terminal de aviação executiva.
Monorepo pnpm + Turborepo: `apps/api` (NestJS DDD, Prisma, Postgres, Vitest), `apps/web` (Next.js 15 App Router, Tailwind v4), `packages/contracts` (schemas Zod 4 compartilhados).

## Fluxo de trabalho: superpowers

Todo trabalho novo segue o fluxo do plugin **superpowers**, e tudo fica documentado neste repositório:

1. `superpowers:brainstorming`: entender o que se quer e escrever o design em `docs/superpowers/specs/YYYY-MM-DD-<tema>-design.md`.
2. `superpowers:writing-plans`: transformar o design aprovado em plano em `docs/superpowers/plans/YYYY-MM-DD-<tema>.md`.
3. `superpowers:subagent-driven-development` ou `superpowers:executing-plans`: executar o plano tarefa a tarefa.
4. `superpowers:test-driven-development` em toda regra de domínio e use case (teste antes do código).
5. `superpowers:systematic-debugging` para qualquer bug ou teste falhando.
6. `superpowers:verification-before-completion` antes de dizer que algo está pronto (rode os comandos, mostre a saída).
7. `superpowers:requesting-code-review` ao fim de cada fase; `superpowers:finishing-a-development-branch` para integrar.

## Fontes de verdade

- Design aprovado: `docs/superpowers/specs/2026-12-17-apex-terminal-design.md`
- Tokens e padrões visuais: `docs/design/design-tokens.md`
- Protótipo de telas (aprovado): https://claude.ai/artifact/WCzKYwyTZhW7pGTy5UxzLA

## Regras inegociáveis

- **Next.js 15** (não 16), App Router. Server Components por padrão; `"use client"` só onde há interação.
- A estrutura de pastas DDD do PDF em `apps/api/src/modules/reservations/` é seguida literalmente. Use cases não importam Nest nem Prisma.
- Use cases retornam `Either`; erros de domínio são classes tipadas com `code` do catálogo de `packages/contracts`.
- Todos os DTOs de entrada são validados com Zod 4 de `packages/contracts`.
- Tokens só em cookies httpOnly (BFF). Nenhum dado de reserva ou passageiro sem autenticação.
- Commits pequenos em Conventional Commits, com o corpo explicando o porquê.
- Interface e mensagens em pt-BR.
