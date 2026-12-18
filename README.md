# Apex Terminal

[![CI](https://github.com/guilhermewall/apex-terminal/actions/workflows/ci.yml/badge.svg)](https://github.com/guilhermewall/apex-terminal/actions/workflows/ci.yml)

Sistema de reservas de um terminal de aviação executiva: salas VIP, gates, hangares e serviços de solo (combustível, catering, handling e bagagens), reservados em janelas de horário (slots) e acompanhados em um ciclo de vida completo (`PENDING → CONFIRMED → CHECKED_IN → COMPLETED`, ou `CANCELLED`).

Monorepo pnpm + Turborepo:

| Pasta                | O que é                                                                |
| -------------------- | ---------------------------------------------------------------------- |
| `apps/api`           | API NestJS (DDD), Prisma e Postgres 16, testes com Vitest              |
| `apps/web`           | Web Next.js 15 (App Router) e Tailwind v4, que fala com a API como BFF |
| `packages/contracts` | Schemas Zod 4 e catálogo de erros compartilhados entre a API e o front |
| `scripts/`           | `pnpm setup` (gera os `.env`) e `pnpm photos` (processa as fotos)      |
| `docs/`              | Design aprovado, tokens visuais, protótipo e planos de implementação   |

Links:

- **Swagger (local):** http://localhost:3333/docs, com o contrato versionado em [`apps/api/openapi.json`](apps/api/openapi.json).
- **Protótipo das telas:** https://claude.ai/artifact/WCzKYwyTZhW7pGTy5UxzLA, os mockups aprovados de desktop e celular que o web segue (cópia em [`docs/design/prototype/`](docs/design/prototype/)).
- **Design e decisões de origem:** [spec](docs/superpowers/specs/2026-12-17-apex-terminal-design.md), [tokens visuais](docs/design/design-tokens.md) e os [planos de implementação](docs/superpowers/plans/), um por fase.
- **Créditos das fotos:** [`CREDITS.md`](CREDITS.md).

## Guia de avaliação

O que olhar primeiro, e onde está:

| Tema                                    | Onde                                                                                                                                                                                                                                                                                                                                             | O que ver                                                                                                                                                     |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Race condition (conflito de slot)       | [`migrations/0002_domain_constraints`](apps/api/prisma/migrations/0002_domain_constraints/migration.sql), [`prisma-slots.ts`](apps/api/src/modules/slots/infra/database/repositories/prisma-slots.ts), [`confirm-reservation.use-case.ts`](apps/api/src/modules/reservations/domain/reservation/application/use-cases/confirm-reservation.use-case.ts) | Três camadas: regra no agregado, `SELECT ... FOR UPDATE` no slot com `lock_timeout`, e no banco o índice único parcial (um ocupante por slot) e a exclusion constraint (slots sem sobreposição). |
| Prova da race condition                 | [`repositories-concurrency`](apps/api/test/integration/repositories-concurrency.e2e-spec.ts), [`repositories-lifecycle-race`](apps/api/test/integration/repositories-lifecycle-race.e2e-spec.ts), [`slots-concurrency`](apps/api/test/integration/slots-concurrency.e2e-spec.ts)                                                                | Confirmações e criações concorrentes num Postgres real: exatamente uma vence, a outra recebe 409.                                                             |
| Domain events e handlers pós-commit     | [`domain-events.ts`](apps/api/src/core/events/domain-events.ts), [`register-reservation-handlers.ts`](apps/api/src/modules/reservations/domain/reservation/application/subscribers/register-reservation-handlers.ts), [`background-jobs.ts`](apps/api/src/core/events/background-jobs.ts)                                                          | Despacho em duas fases: histórico dentro da transação; log de `ReservationConfirmed`, e-mail, tempo real e revalidação do cache depois do commit.              |
| `Either` e erros tipados                | [`either.ts`](apps/api/src/core/either.ts), [`domain-error.ts`](apps/api/src/core/errors/domain-error.ts), [`error-codes.ts`](packages/contracts/src/error-codes.ts), [`domain-error.filter.ts`](apps/api/src/infra/http/domain-error.filter.ts)                                                                                                    | Use cases devolvem `Either`; cada erro tem um `code` do catálogo compartilhado, que o filtro traduz para o status HTTP e o envelope único.                    |
| Cache, tags e revalidação               | [`cache-policy.ts`](apps/web/src/lib/api/cache-policy.ts), [`cache-audit.spec.ts`](apps/web/src/lib/api/cache-audit.spec.ts), [`api/revalidate/route.ts`](apps/web/src/app/api/revalidate/route.ts), [`revalidate-web-cache.handler.ts`](apps/api/src/core/events/revalidate-web-cache.handler.ts)                                             | Cache compartilhado só para dado público, com tags; dado autenticado sempre `no-store`; a API invalida a tag `slots` por webhook depois do commit.            |
| Tempo real (SSE)                        | [`event-stream.controller.ts`](apps/api/src/modules/realtime/interfaces/http/event-stream.controller.ts), [`in-memory-realtime-hub.ts`](apps/api/src/modules/realtime/infra/in-memory-realtime-hub.ts), [`use-live-connection.ts`](apps/web/src/components/realtime/use-live-connection.ts)                                                     | Ticket de uso único, stream direto na API, payload sem dado pessoal, reconexão com backoff.                                                                   |
| BFF e cookies httpOnly                  | [`apps/web/src/middleware.ts`](apps/web/src/middleware.ts), [`lib/api/server.ts`](apps/web/src/lib/api/server.ts)                                                                                                                                                                                                                                | Nenhum token no navegador; refresh antes da página renderizar.                                                                                                |
| Estrutura DDD do PDF                    | [`apps/api/src/modules/reservations/`](apps/api/src/modules/reservations/)                                                                                                                                                                                                                                                                       | `domain/reservation/{enterprise,application}`, `infra`, `interfaces/http` (um controller por endpoint, presenters separados dos mappers).                    |

## Rodando localmente

### Pré-requisitos

- **Node 22** (a versão está no `.nvmrc`: `nvm use`).
- **pnpm 12**: `corepack enable`. A versão exata vem do campo `packageManager` do `package.json`.
- **Docker** em execução (o Postgres 16 sobe em container). Sem Docker, veja [abaixo](#sem-docker-postgres-próprio).

### Do zero, com Docker

```bash
git clone https://github.com/guilhermewall/apex-terminal.git
cd apex-terminal
nvm use && corepack enable
pnpm install     # dependências de todos os pacotes (já compila o packages/contracts)
pnpm setup       # cria apps/api/.env e apps/web/.env a partir dos .env.example e gera os segredos
pnpm db:up       # sobe o Postgres (container, porta 5433 do host) e espera ficar saudável
pnpm db:migrate  # aplica as migrations
pnpm db:seed     # limpa os dados de domínio e recria os dados de demonstração
pnpm dev         # API (:3333) e web (:3000) juntos, via turbo
```

- Web em **http://localhost:3000**: a página pública abre sem login; entre em `/login` com uma das [credenciais](#credenciais).
- API em **http://localhost:3333**, Swagger em **http://localhost:3333/docs** e o contrato em JSON em `/docs-json`. Cada rota documenta também os erros que pode devolver: o envelope único (`ErrorResponse`, o mesmo `errorResponseSchema` de `packages/contracts`) e os códigos do catálogo agrupados pelo status HTTP.
- Para subir só um dos dois: `pnpm --filter @apex/api dev` ou `pnpm --filter @apex/web dev`.

`pnpm setup` é seguro de rodar quantas vezes quiser: nunca sobrescreve um `.env` existente. Se o `.env.example` ganhou chaves novas depois que você criou o seu, ele **acrescenta só as que faltam** (gerando os segredos) e lista quais foram adicionadas, sem tocar nos valores que você já tinha.

### Sem Docker (Postgres próprio)

Precisa de um **Postgres 16** com a extensão `btree_gist` disponível (vem no pacote `contrib`, presente nas instalações comuns; a migration a cria).

1. Crie o usuário e os dois bancos. Os testes de integração usam `apex:apex@…/apex_test` fixo no [`apps/api/.env.test`](apps/api/.env.test), por isso vale manter esse usuário e senha:

   ```sql
   CREATE USER apex WITH PASSWORD 'apex' CREATEDB; -- CREATEDB: o `prisma migrate dev` usa um banco sombra
   CREATE DATABASE apex OWNER apex;
   CREATE DATABASE apex_test OWNER apex;
   ```

2. Se o seu Postgres não está na porta 5433, informe a porta num `.env` na **raiz** **antes** do `pnpm setup`: `echo 'APEX_DB_PORT=5432' > .env`. O `pnpm setup` grava essa porta em `DATABASE_URL` e `DIRECT_URL` do `apps/api/.env`, e os testes de integração a aplicam ao `.env.test`. Para outro host, usuário ou banco, edite `DATABASE_URL` e `DIRECT_URL` no `apps/api/.env` (localmente as duas são iguais).
3. Siga o passo a passo acima **sem** o `pnpm db:up`: `pnpm install`, `pnpm setup`, `pnpm db:migrate`, `pnpm db:seed`, `pnpm dev`.

### O que o seed cria

O seed é de **reset**: apaga os dados de domínio (usuários, recursos, slots, reservas, histórico, refresh tokens e chaves de idempotência) e recria tudo relativo ao momento em que roda. Rodar de novo sempre deixa o banco demonstrável, com os mesmos ids.

- 4 usuários e os 13 recursos (3 salas VIP, 3 gates, 3 hangares, combustível Jet A-1, catering de bordo, handling e bagagens), cada um com o caminho das suas fotos.
- Slots de **D−2 a D+7** (D é hoje em Brasília), entre 06:00 e 23:00: de 1 em 1 h para salas e gates, blocos de 2 h para hangares e de 30 min para serviços (uma amostra por recurso por dia, uns 8).
- Reservas nos 5 status, incluindo:
  - **3 PENDING disputando a Sala VIP Aurora em D+1 às 15:00** (confirmar uma cancela as outras duas por conflito);
  - uma **CONFIRMED que começa em agora + 2h40** (o cancelamento já está bloqueado pela regra das 4 h);
  - uma **CHECKED_IN em andamento**;
  - **COMPLETED** e **CANCELLED** (por usuário e por conflito) no passado, com o histórico completo;
  - uma **PENDING expirada** (o slot passou sem ninguém confirmar).

As reservas do seed são criadas pelo mesmo agregado da API, então as regras de negócio valem para elas, e o histórico (`ReservationStatusChange`) sai dos mesmos eventos de domínio.

**Trava de produção:** como o seed trunca tabelas, ele **recusa rodar com `NODE_ENV=production`** a menos que você passe `SEED_CONFIRM=apex-reset` (reset deliberado do banco de demonstração).

### Comandos úteis

```bash
pnpm db:reset                          # recria o schema do zero (migrations + seed)
pnpm --filter @apex/api openapi:export # regera apps/api/openapi.json (não abre porta nem precisa do banco)
pnpm --filter @apex/contracts build    # recompila os contratos depois de mexer em packages/contracts
pnpm photos                            # baixa e reprocessa as fotos (só quando sources.json muda)
pnpm format                            # Prettier em tudo
```

### Problemas comuns

**A porta 5433 já está em uso** (`port is already allocated` no `pnpm db:up`). Defina a porta uma única vez num `.env` na **raiz** do repositório (ignorado pelo git; o docker compose o lê sozinho):

```bash
echo 'APEX_DB_PORT=5434' > .env
pnpm setup      # se o apps/api/.env ainda não existe, ele já nasce com a porta 5434
pnpm db:up
```

Essa única configuração vale para `db:up`, `db:migrate`, `db:seed` e para os testes e2e (que trocam a porta de `apps/api/.env.test` sozinhos). Só o `apps/api/.env` **já existente** precisa de ajuste manual: troque `5433` por `5434` em `DATABASE_URL` e `DIRECT_URL`. Também vale `APEX_DB_PORT=5434 pnpm db:up` pontual, mas aí a porta não persiste para os outros comandos.

**A porta 3333 da API está ocupada** (`EADDRINUSE`). Mude `PORT` em `apps/api/.env` (por exemplo `PORT=3334`) e rode `pnpm setup` de novo **só se** o `apps/web/.env` ainda não existir; se já existir, ajuste `API_URL` nele à mão.

**O Docker está parado** (`Cannot connect to the Docker daemon`, ou a API acusa `Can't reach database server`). Abra o Docker Desktop (ou inicie o daemon) e rode `pnpm db:up` de novo; ele espera o Postgres ficar saudável antes de voltar.

**A API não sobe e mostra "Configuração inválida da API".** É a validação de ambiente: ela lista todas as chaves com problema, o que são e como resolver. Exemplo real, com `JWT_SECRET` ainda no placeholder e `BFF_SHARED_SECRET` ausente:

```text
✖ Configuração inválida da API (apps/api/.env)

  • JWT_SECRET: ainda é o placeholder __GENERATE__ do .env.example.
    O que é: segredo para assinar os access tokens (mín. 32 caracteres).
    Como resolver: gere com `openssl rand -base64 48` ou rode `pnpm setup`.

  • BFF_SHARED_SECRET: obrigatória e não foi definida.
    O que é: segredo que o BFF (Next.js) envia no header x-apex-bff-secret para a API confiar no IP do cliente no rate limit (mín. 32 caracteres).
    Como resolver: gere com `openssl rand -base64 48` ou rode `pnpm setup`; use o mesmo valor no front.

Veja apps/api/.env.example e a seção "Rodando localmente" do README.
```

O web faz o mesmo ("Configuração inválida do web"). **O `.env` é antigo e falta uma chave nova** (o caso acima, `BFF_SHARED_SECRET`): rode `pnpm setup` de novo; ele acrescenta as chaves que faltam sem alterar o que você já tem.

**Quero zerar o banco local.** `docker compose down -v` apaga o container e o volume; depois `pnpm db:up && pnpm db:migrate && pnpm db:seed`. Para só refazer os dados, `pnpm db:seed` basta.

## Variáveis de ambiente

Tudo é criado pelo `pnpm setup`. Os dois apps validam o ambiente ao subir com Zod e **não sobem com a configuração inválida**: o boot lista todas as chaves ruins, o motivo e como resolver.

### API (`apps/api/.env`)

O modelo é [`apps/api/.env.example`](apps/api/.env.example). Esta tabela é conferida por um teste contra o schema em `apps/api/src/infra/env/env.schema.ts` ([`readme-env-table.spec.ts`](apps/api/test/unit/readme-env-table.spec.ts)): uma variável nova no schema sem linha aqui quebra o build.

| Variável                      | Obrigatória / padrão                                         | O que é                                                                                                         |
| ----------------------------- | ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                    | `development`                                                | Ambiente: `development`, `test` ou `production`.                                                                |
| `PORT`                        | `3333`                                                       | Porta HTTP da API.                                                                                              |
| `DATABASE_URL`                | padrão local (`localhost:5433`); **obrigatória em produção** | URL do Postgres usada pela API em execução. Em produção pode ser a URL com pooler.                              |
| `DIRECT_URL`                  | **obrigatória** para o Prisma (migrations e seed)            | Conexão direta com o Postgres, sem pooler, usada pelas migrations. Local é igual à `DATABASE_URL`.              |
| `JWT_SECRET`                  | **obrigatória** (gerada pelo `pnpm setup`)                   | Segredo que assina os access tokens (mínimo 32 caracteres).                                                     |
| `ACCESS_TOKEN_TTL_SECONDS`    | `900`                                                        | Validade do access token, em segundos (15 min).                                                                 |
| `REFRESH_TOKEN_TTL_DAYS`      | `7`                                                          | Validade do refresh token, em dias.                                                                             |
| `REFRESH_REUSE_GRACE_SECONDS` | `10`                                                         | Janela em que um refresh recém-rotacionado ainda é aceito (corrida entre abas), em segundos.                    |
| `WEB_URL`                     | `http://localhost:3000`                                      | URL pública do front (Next.js).                                                                                 |
| `CORS_ORIGIN`                 | o valor de `WEB_URL`                                         | Origem liberada no CORS. Deve ser a origem do web: o navegador abre o `EventSource` direto na API.              |
| `MAIL_PROVIDER`               | `console`                                                    | `console` só registra o e-mail no log; `brevo` envia de verdade (exige `BREVO_API_KEY`).                        |
| `BREVO_API_KEY`               | obrigatória só com `MAIL_PROVIDER=brevo`                     | Chave da API do provedor de e-mail.                                                                             |
| `MAIL_FROM`                   | `nao-responda@apex.dev`                                      | Remetente dos e-mails.                                                                                          |
| `MAIL_FROM_NAME`              | `Apex Terminal`                                              | Nome do remetente que aparece na caixa de entrada.                                                              |
| `REVALIDATE_SECRET`           | **obrigatória** (gerada pelo `pnpm setup`)                   | Segredo compartilhado com o front para revalidar o cache (mínimo 16 caracteres).                                |
| `BFF_SHARED_SECRET`           | **obrigatória** (gerada pelo `pnpm setup`)                   | Segredo que o BFF envia à API para ela confiar no IP do cliente no rate limit (mínimo 32). O front usa o mesmo. |
| `AUTH_RATE_LIMIT`             | `10`                                                         | Requisições por janela, por IP, nas rotas de auth.                                                              |
| `AUTH_RATE_TTL_SECONDS`       | `60`                                                         | Duração da janela do rate limit, em segundos.                                                                   |
| `LOGIN_EMAIL_RATE_LIMIT`      | `5`                                                          | Falhas de login (credenciais inválidas) por janela para o mesmo e-mail; login certo não conta.                  |
| `LOG_LEVEL`                   | `info`                                                       | Nível de log: `fatal`, `error`, `warn`, `info`, `debug`, `trace` ou `silent`.                                   |

Fora do schema da API (usadas pelas ferramentas):

| Variável       | Padrão | O que é                                                                                                                      |
| -------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------- |
| `APEX_DB_PORT` | `5433` | Porta do host para o Postgres. Ponha em `.env` na raiz: vale para o compose, o `pnpm setup` e os e2e (o container usa 5432). |
| `SEED_CONFIRM` | -      | `apex-reset` libera o seed com `NODE_ENV=production`. Sem isso o seed recusa rodar em produção.                              |

### Web (`apps/web/.env`)

O modelo é [`apps/web/.env.example`](apps/web/.env.example). O `pnpm setup` cria o do web **depois** do da API e **copia** `JWT_SECRET`, `BFF_SHARED_SECRET` e `REVALIDATE_SECRET` do `apps/api/.env`: a API valida/usa os três e o web precisa dos mesmos valores (o web verifica os access tokens, assina as chamadas à API com os dois primeiros e confere o terceiro no webhook `POST /api/revalidate`). `API_URL` sai da `PORT` da API. Se o `apps/web/.env` já existe com um segredo diferente do da API, o `pnpm setup` avisa e não sobrescreve. Nenhuma variável tem prefixo `NEXT_PUBLIC_`.

| Variável            | Obrigatória / padrão      | O que é                                                                                                                                           |
| ------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `API_URL`           | **obrigatória**           | URL da API, chamada só pelo servidor do Next (`http://localhost:3333`).                                                                           |
| `API_PUBLIC_URL`    | o valor de `API_URL`      | URL da API que o **navegador** usa para o tempo real (SSE, `GET /events/stream?ticket=`). Só muda quando o navegador alcança a API por outra URL. |
| `JWT_SECRET`        | **obrigatória** (copiada) | Verifica os access tokens no middleware (mínimo 32). Igual ao da API.                                                                             |
| `BFF_SHARED_SECRET` | **obrigatória** (copiada) | Enviado no header `x-apex-bff-secret` para a API confiar no IP do cliente (mín. 32). Igual ao da API.                                             |
| `REVALIDATE_SECRET` | **obrigatória** (copiada) | Header `x-apex-revalidate-secret` que a API envia ao `POST /api/revalidate` para invalidar o cache público (mín. 16). Igual ao da API.            |
| `WEB_URL`           | **obrigatória**           | URL pública do web (`http://localhost:3000`).                                                                                                     |
| `NODE_ENV`          | `development`             | `development`, `test` ou `production`.                                                                                                            |

## Testes

| Suíte                     | Comando                       | O que cobre                                                                                                                                                                                                 |
| ------------------------- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unitários (os 3 pacotes)  | `pnpm test`                   | **1.907 testes**: API 564 (use cases e regras com repositórios em memória e fakes), web 1.282 (componentes, BFF, cache, tempo real, fotos; Vitest e Testing Library), contracts 61.                          |
| Integração (API)          | `pnpm test:e2e`               | **283 testes** em 14 arquivos, com Postgres real no banco `apex_test` (o Postgres precisa estar no ar: `pnpm db:up`): HTTP de ponta a ponta, constraints, concorrência, SSE, seed.                           |
| Scripts                   | `pnpm test:scripts`           | 12 testes do `pnpm setup` e do processamento de fotos (`node --test`).                                                                                                                                      |
| Lint, tipos e formatação  | `pnpm turbo lint typecheck`, `pnpm format:check` | ESLint estrito e `tsc --noEmit` em cada pacote; Prettier no repositório.                                                                                                                  |

Os números são os desta versão; os nomes dos testes descrevem o comportamento ("não permite cancelar a menos de 4h do início"). Não há E2E de navegador, conforme o PDF (Playwright está em "Com mais tempo"). Para rodar só um pacote: `pnpm --filter @apex/web test`.

**CI** ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)), em todo PR e push na `main`: formatação, lint, tipos, unitários, testes dos scripts, Postgres 16 como service container (cria o `apex_test`, aplica as migrations e roda o e2e), checagem de drift do `apps/api/openapi.json` e build. Não usa nenhum secret: os valores são fictícios e declarados no próprio workflow, então PRs de fork rodam igual.

## Credenciais

Todos os usuários usam a senha **`Apex@2026!`**.

| E-mail            | Papel  | Nome          |
| ----------------- | ------ | ------------- |
| `admin@apex.dev`  | ADMIN  | Helena Duarte |
| `agent@apex.dev`  | AGENT  | Marina Alves  |
| `agent2@apex.dev` | AGENT  | Rafael Costa  |
| `viewer@apex.dev` | VIEWER | Lucas Prado   |

Qual usuário usar em cada teste (QA):

| Para testar                                                     | Use                                                                                                      |
| --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Reservas: criar, confirmar, check-in, concluir, cancelar        | `agent@apex.dev` ou `agent2@apex.dev` (com os dois dá para simular dois agentes disputando o mesmo slot) |
| Mapa de slots (`/admin/slots`) e documento completo             | `admin@apex.dev`                                                                                         |
| Só leitura (sem ações, sem `/admin/slots`, documento mascarado) | `viewer@apex.dev`                                                                                        |
| Página pública de disponibilidade e galeria                     | sem login: abra `/` em uma aba anônima                                                                   |

Para experimentar pelo Swagger: `POST /auth/login`, copie o `accessToken` e use em **Authorize**.

## Decisões técnicas e desvios do PDF

O PDF define o núcleo; o que segue foi decidido além dele ou em desacordo com ele, sempre com o motivo.

### Modelagem

- **Slot é recurso mais janela de tempo.** O PDF diz "Slot representa o recurso" e também fala em conflito por "data + hora + recurso". Modelamos `Resource` (sala VIP, gate, hangar, serviço) e `Slot` (um recurso numa janela `[início, fim)`): o conflito vira "duas reservas ocupando o mesmo slot", e a sobreposição de janelas do mesmo recurso é barrada no banco.
- **Capacidade com uso exclusivo.** A capacidade limita o tamanho do grupo (`partySize ≤ capacity`, R7, obrigatório só em salas VIP e gates), mas o slot é de uso exclusivo: uma reserva ocupa o slot inteiro, nunca dividido entre grupos. Isso mantém a regra do PDF (nada de duas confirmadas no mesmo slot) simples e verificável por um índice único.
- **Paginação por offset com números de página** (`page`, `pageSize` até 50). A página fica na URL, é compartilhável, funciona em Server Components sem estado no cliente, e o volume de reservas de um terminal não pede cursor.

### Papéis e passageiro

**O passageiro não é usuário do sistema.** O PDF define três papéis (ADMIN, AGENT e VIEWER), e as reservas são registradas por agentes em nome de passageiros, tripulações e prestadores de serviço. O passageiro é atendido pela **página pública de disponibilidade** (sem conta) e pelos **e-mails de confirmação e cancelamento**, endereçados ao e-mail do passageiro principal (o padrão é o `ConsoleMailer`, que registra a mensagem no log da API com o endereço mascarado; com `MAIL_PROVIDER=brevo` o envio é real, veja "Tempo real, e-mail e revalidação do cache"). O VIEWER é um usuário interno de acompanhamento, não o passageiro; por isso o visitante anônimo também não é VIEWER.

| Quem                | O que pode                                                                                                                                                 |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Visitante sem login | Página pública de disponibilidade e galeria dos recursos. Nenhum dado de reserva ou de passageiro.                                                         |
| VIEWER              | Só leitura: lista, detalhe e histórico das reservas, com o documento mascarado. Sem ações e sem `/admin/slots`.                                            |
| AGENT               | Cria, confirma, faz check-in (de 2 h antes do início até o fim do slot), conclui e cancela reservas. Documento mascarado. Sem gestão de slots.             |
| ADMIN               | Tudo o que o AGENT faz, mais o documento completo e `/admin/slots`: mapa do dia, criar e remover slot, e confirmar, fazer check-in e concluir pelo painel. |

A API impõe os papéis (`403` quando falta permissão), não só a interface: criar, confirmar, check-in, concluir e cancelar exigem AGENT ou ADMIN, e criar, remover slot e o mapa do dia exigem ADMIN.

### Endpoints além do PDF

- **`GET /resources/:idOrSlug`**: o detalhe do recurso aceita o id ou o slug, porque a página pública do recurso usa o slug na URL e o restante da API trabalha com o id; assim o front não precisa de uma consulta extra de tradução.
- **`DELETE /slots/:id`**: o PDF cria slots mas não os remove; sem isso o ADMIN não corrige um slot criado errado. É remoção lógica (`deletedAt`) e só vale enquanto o slot não tem reservas ativas (R11, `SLOT_HAS_RESERVATIONS`).
- **`GET /slots/board`**: o mapa do dia do ADMIN (slots por recurso com status agregado e quantos pedidos pendentes). Montá-lo no cliente a partir de `/slots` e `/reservations` custaria uma consulta por recurso.
- **`GET /slots/:id` (público) e `GET /slots?availability=all`**: o protótipo mostra horários já confirmados como indisponíveis, e o login com `next=/reservations/new?slotId=…` precisa mostrar recurso e horário de um slot conhecido só pelo id. A API expõe só o booleano `available`, nunca quem reservou: o leitor conta os ocupantes (`OCCUPYING_STATUSES`) sem selecionar nenhuma coluna de reserva ou passageiro. O padrão de `/slots` continua `free`, então o contrato antigo não muda. `GET /slots/:id` devolve também o slot que já começou (com `available: false`, para a tela ainda mostrar o que a pessoa ia reservar); removido ou inexistente é `404 SLOT_NOT_FOUND`, e um id que não é UUID também (nunca 500); só um id com mais de 100 caracteres é barrado antes da busca, com `422 VALIDATION_ERROR`. `slotResponse` ganhou `available`; o slot embutido na reserva e a resposta de `POST /slots` usam `slotSummary`, sem o campo, porque ali "disponível" não faz sentido.
- **`POST /events/ticket` e `GET /events/stream`**: o tempo real. O primeiro (Bearer) devolve um ticket de uso único, válido por 30 s; o segundo abre o stream SSE (`?ticket=`). Detalhes em "Tempo real, e-mail e revalidação do cache".
- **`GET /reservations/:id/history`**: a linha do tempo de uma reserva (quem fez o quê e quando, incluindo ações do sistema). É o que torna o cancelamento por conflito explicável.
- **`Idempotency-Key` em `POST /reservations`**: um clique duplo ou um retry de rede não pode criar duas reservas. Detalhes abaixo.
- **`POST /auth/refresh` com rotação e detecção de reuso**: cada refresh devolve um token novo e invalida o anterior; se um token já usado reaparece, a **família inteira** é revogada (indício de roubo). Uma janela curta (`REFRESH_REUSE_GRACE_SECONDS`) tolera duas abas renovando ao mesmo tempo.
- **`GET /health`**: verifica o banco com `SELECT 1` e desiste em 2 s (`503`), para um healthcheck nunca ficar pendurado num banco que não responde.

### Autenticação

- **`refreshToken` tem no máximo 256 caracteres** (`/auth/refresh` e `/auth/logout`, `422` acima disso): o token emitido tem bem menos, e o limite evita hashear e consultar o banco com um corpo arbitrariamente grande.
- **`POST /auth/logout` é público.** O refresh token no corpo é a credencial. Exigir o access token faria o logout falhar justamente quando ele já expirou, e o caminho "renovar para poder sair" rotacionaria a própria família que se quer revogar. A rota é idempotente: devolve 200 mesmo com um token desconhecido, sem revelar se ele existia.

### Reservas e race condition

- **Race condition em três camadas.** (1) O agregado aplica a máquina de estados e as regras; (2) a transação trava a linha do slot (`SELECT ... FOR UPDATE`, `lock_timeout` de 5 s, que vira `409 CONCURRENT_OPERATION`) e relê a reserva antes de decidir; (3) o banco recusa o que escapar: índice único parcial (um ocupante por slot: R1), exclusion constraint em `tstzrange` (slots sem sobreposição no recurso: R10) e CHECKs (`endsAt > startsAt`; a causa do cancelamento existe se, e somente se, a reserva está cancelada).
- **Por que travamos a linha do slot (desvio do desenho inicial, que previa só o índice único).** A revisão achou uma atualização perdida: confirmar e cancelar a mesma reserva ao mesmo tempo liam `PENDING`, uma gravava `CANCELLED` e a outra, com a leitura velha, gravava `CONFIRMED` por cima, ressuscitando uma reserva cancelada. Constraints só impedem dois ocupantes; não impedem uma atualização perdida na mesma linha. A criação de slots serializa pela linha do recurso: sem isso, dois `POST /slots` sobrepostos se esperam na exclusion constraint e o Postgres aborta um com deadlock (500).
- **Confirmar uma reserva já cancelada por conflito devolve `409 SLOT_ALREADY_BOOKED`**, e não "transição inválida". Do ponto de vista de quem clica, o que aconteceu é que outro pedido ficou com o slot; a mensagem diz isso. A causa do cancelamento é gravada de forma explícita (`cancellationCause`: `USER` ou `SLOT_CONFLICT`), nunca deduzida de quem agiu.
- **A regra de ocupação (R1) mora em `packages/contracts`** (`OCCUPYING_STATUSES` e `occupiesSlot`, ao lado do enum `ReservationStatus`). Reservations (conflito), slots (disponibilidade e painel) e o painel web falam a mesma regra; se ela ficasse no domínio de reservations, slots teria de importar reservations, invertendo a dependência natural (reservations → slots). Um teste de arquitetura impede essa importação.
- **`POST /slots` recusa slot que já começou** (`422 SLOT_IN_PAST`): um slot no passado nunca poderia ser reservado.

### Idempotência de `POST /reservations`

- A chave vale **24 h** por usuário. Mesma chave e mesmo corpo devolve a resposta guardada (header `Idempotent-Replayed: true`); mesma chave com corpo diferente, `422 IDEMPOTENCY_KEY_REUSED`.
- Guarda **sucessos (2xx) e erros de domínio 4xx**. Um erro dependente do tempo, como `SLOT_NOT_AVAILABLE`, também é repetido na resposta (como faz a Stripe): o retry com a mesma chave deve dar a mesma resposta; para tentar de novo, o front gera uma chave nova.
- **5xx libera a chave** (nada é guardado): o cliente pode tentar de novo.
- Uma chave `in_progress` abandonada (processo que caiu) pode ser retomada **após 60 s**. Uma requisição paralela com a mesma chave espera até 3 s pelo resultado da primeira e depois recebe `409 CONCURRENT_OPERATION`.

### Rate limit

- Nas rotas de auth, por **IP do cliente**. O tráfego chega pelo BFF (o servidor do front), então o IP real viaja num header, e só é aceito quando acompanhado do `BFF_SHARED_SECRET` (comparação em tempo constante); sem o segredo, usa-se o IP da conexão. Do contrário qualquer cliente forjaria o próprio balde.
- No login há um segundo balde **por e-mail** que conta **só as falhas** (`INVALID_CREDENTIALS`): segura quem tenta adivinhar a senha de uma conta mesmo vindo de vários IPs, sem bloquear várias pessoas entrando certo na mesma conta de demonstração. Atingido o limite, o e-mail fica bloqueado até a janela (aberta pela primeira falha) fechar, inclusive para a senha certa. Um login certo não zera o balde, para um acerto no meio não devolver tentativas a quem está adivinhando. Cada tentativa reserva a vaga antes de conferir a senha e a devolve se o resultado não for falha de credencial; assim tentativas simultâneas não passam todas pela checagem antes de alguma ser contada. O balde por IP continua contando toda requisição.

### Web: BFF, cookies httpOnly e cache

**O navegador nunca vê um token.** Um token em JavaScript do navegador é roubável por XSS. O login é uma Server Action que chama a API e grava `apex_at` (access) e `apex_rt` (refresh) em cookies `httpOnly`, `sameSite=lax`, `path=/` (e `secure` em produção). Nenhum token vai para props, `localStorage` ou URL. O middleware verifica o access token com `jose` e, perto de expirar, renova **antes** da página renderizar, reescrevendo os cookies também nos headers da mesma requisição: o Server Component já recebe o token novo (sem o "primeiro clique depois de expirar dá erro"). Duas requisições paralelas com o mesmo refresh (prefetch e navegação) recebem `REFRESH_TOKEN_ROTATED` na segunda; o middleware não desloga, segue com o que tem ou repete a URL com os cookies novos.

| Dado                                                              | Política                                     | Por quê                                                                             |
| ----------------------------------------------------------------- | -------------------------------------------- | ----------------------------------------------------------------------------------- |
| Recursos e slots (públicos, sem token)                            | `publicCache(tags)`: `revalidate: 60` + tags | Mesmo conteúdo para todos; a tag permite revalidar sob demanda.                     |
| Reservas, histórico, `/auth/me`, mutações                         | `privateNoStore()`: `cache: 'no-store'`      | É dado de um usuário. Cache por tempo serviria a reserva de uma pessoa a outra.     |
| `/slots/board` e `/reservations?slotId=` (mapa e painel do admin) | `privateNoStore()`: `cache: 'no-store'`      | Trazem nome do criador e pedidos de reserva: dado autenticado, sempre lido na hora. |

Dado autenticado não tem cache por tempo: a reserva muda por ação de terceiros (confirmação, cancelamento por conflito) e mostrar estado velho em uma fila de aprovação é pior que uma chamada a mais. As páginas usam `cache()` do React só para deduplicar dentro de uma requisição.

A regra é imposta em dois lugares: `apiFetch` lança erro se receber `accessToken` junto de `next.revalidate`, `next.tags` ou `force-cache`, e `cache-audit.spec.ts` falha se algum call site escolher o cache sem os helpers de `lib/api/cache-policy.ts`. Chamadas com cache compartilhado enviam só headers constantes (sem `x-request-id` nem IP do cliente, que variam por visita), senão a chave do Data Cache do Next nunca repetiria e o cache jamais daria hit.

### Web: Server e Client Components

Tudo é Server Component, a menos que precise de estado ou de evento do navegador. Client Components: o formulário de login e o de nova reserva (estado, validação e `useActionState`), o seletor de pessoas e o de dia (`components/ui/date-nav.tsx`, interação), os filtros da listagem (escrevem na URL), o diálogo de cancelamento e as ações do detalhe (Radix Dialog, estado pendente), o menu do usuário e o link ativo da navegação (`usePathname`), as fronteiras de erro e o botão "Tentar de novo" (exigência do Next), `FreshRegion`/`stale-data` (limites de Suspense da navegação), e as peças de apoio `components/ui/dialog.tsx` (Radix Dialog), `components/reservations/list/list-skeleton.tsx`, `components/errors/current-path.tsx` (`usePathname`) e `components/errors/error-boundary-ticket.tsx` (`useRouter`, usado pelos boundaries).

Os da página pública e do admin de slots, todos por interação ou por API do navegador:

- **Página pública e galeria:** `search-form` (escreve a busca na URL), `faq` (acordeão), `availability-error` e `results-skeleton` (fallbacks que o RSC manda como referência curta) e, em `gallery/`, `mosaic` e `carousel` (abrem e rolam as fotos), `lightbox` (Radix Dialog, foco preso e teclado) e `time-picker` (a seleção do horário é estado do cliente).
- **Admin de slots:** `board-click` (o clique no mapa só reescreve a URL), `day-nav` (troca o dia), `live-proposal` (o bloco tracejado do slot novo segue o formulário), `new-slot-form`, `remove-slot-button`, `confirm-request-button` e `quick-action` (chamam as rotas do BFF e dependem de estado pendente), `panel-feedback` e `panel-focus` (guardam banner e foco fora da região que remonta a cada resposta), `panel/panel-sheet` (a folha do celular, Radix Dialog) e `panel/scroll-to-panel` (veja abaixo).

### Web: telas e navegação

- **São Paulo em todo lugar.** Datas, filtro de dia e "hoje" usam `America/Sao_Paulo`, nunca o fuso da máquina: um slot às 22:30 de Brasília aparece em hoje, às 22:30, e não à 01:30 do dia seguinte.
- **Uma `Idempotency-Key` por montagem do formulário** de nova reserva, mais o botão desabilitado no envio: o clique duplo cria uma reserva só. Para tentar de novo depois de um erro de domínio, o formulário gera outra chave.
- **Nova reserva vinda de um horário escolhido.** Chegando com `?slotId=` no desktop, o formulário já filtra o tipo do recurso, rola até "Horário" e põe o foco em "Nome completo": na avaliação, a página abria nas fotos e não ficava claro que o formulário estava logo abaixo. No celular a ordem natural já deixava isso claro.
- **Coluna centralizada em telas largas.** As páginas logadas usam uma coluna de até 1240px, centralizada: o protótipo foi desenhado em cerca de 1440px, e sem o centro o conteúdo ficava encostado à esquerda em monitores maiores.
- **Navegação em produção com contorno (React/Flight 19.2).** No build de produção, uma transição de navegação às vezes nunca terminava por causa da divisão de linhas RSC no Flight do React 19.2. O contorno (um limite de Suspense novo por resposta) está descrito nos comentários do topo de `apps/web/src/app/(app)/reservations/page.tsx` e de `apps/web/src/app/(app)/reservations/[id]/fresh-region.tsx`. **Qualquer atualização de Next ou React deve repetir a sonda de navegação em produção** (`next build && next start`, navegar entre listagem e detalhe) antes de remover ou confiar no contorno. O mesmo padrão vale para `/` (a busca navega com outros `searchParams`) e para `/admin/slots` (o clique no mapa): a banda fica fora do Suspense e a região de dados num `<Suspense key>` novo a cada resposta.
- **Mutações do admin via rotas do BFF.** Criar e remover slot, confirmar pedido, check-in e concluir não são Server Actions: os botões do painel chamam `fetch` em rotas do BFF (`POST /api/admin/slots`, `DELETE /api/admin/slots/{id}`, `PATCH /api/admin/reservations/{id}/(confirm|check-in|complete)`), que respondem JSON. Com a resposta, o cliente navega com `router.replace(href, { scroll: false })`, a mesma chamada do clique no mapa, ou relê a página com `router.refresh()` (check-in, concluir e as recusas 409/422/404, que já revalidaram).
  - **Por quê:** no build de produção (Next 15.5, React 19.2), a resposta de uma Server Action junto com a região de Suspense com chave da página travava a navegação seguinte: ela não terminava e não destravava. Redirect dentro da action, `router.replace` numa transição, `router.replace` num `setTimeout` e um "empurrão" periódico reproduziram o problema. A navegação do clique no mapa, sem resposta de action, nunca reproduziu. A rota do BFF tira a resposta da action do caminho.
  - **O que as rotas fazem:** o mesmo núcleo das actions (sessão pelos cookies httpOnly, validação Zod, mapeamento de erro único, `revalidateTag('slots')` e `revalidatePath`, chamada sem cache compartilhado). Elas conferem a origem (`Sec-Fetch-Site`/`Origin`), já que a proteção de CSRF das Server Actions não vale para rotas. Sem sessão, respondem o login "expirado" no JSON e o cliente navega. O middleware também passa por `/api/admin` para renovar o access token, sem redirecionar.
  - **O limite:** login, logout, nova reserva e as ações do Detalhe continuam Server Actions.
- **Página pública com cache compartilhado e sem dado pessoal.** `/` e `/resources/[slug]` são Server Components que só falam com endpoints públicos (`/resources`; `/slots?availability=free` na home e `/slots?availability=all` na galeria) via `publicCache` (revalidate de 60 s, tags `slots` e `resources`), então todo visitante reaproveita a mesma resposta. Nunca chamam `/reservations*` nem `/slots/board`: o único dado de ocupação é o booleano `available`, e nenhum nome, código APX ou contagem de pendentes chega ao HTML. A data da busca vale de hoje até hoje + 90 dias; fora disso cai em hoje, como qualquer valor inválido (sem o teto, cada data da URL seria uma chave de cache nova e um visitante anônimo poderia furar o cache). Se a busca não tem horário no dia pedido, a página procura o **próximo horário livre em até 7 dias** e oferece ir até ele.
- **Visitante, staff e VIEWER no botão de reservar.** A sessão é só verificada na página pública (sem refresh: o middleware não cobre `/` nem `/resources`; token expirado vale como visitante) e decide só o destino do horário: o visitante vai para `/login?next=<nova reserva>`, AGENT e ADMIN direto para `/reservations/new?slotId=…&partySize=…`, e o VIEWER vê os horários sem link e a nota "Seu acesso é só de leitura.", porque o visitante anônimo não é VIEWER.
- **Galeria como página, não como intercepting route.** O protótipo mostra a galeria sobre a home, mas uma rota interceptada seria um segundo caminho de navegação RSC, sujeito ao travamento de produção descrito acima. A galeria é uma página própria (`/resources/[slug]`); "Fechar" e "Voltar" levam à home com a busca de origem. Fica sem `loading.tsx` de propósito: com ele o 200 sairia antes do `notFound()` e um slug desconhecido não seria 404 de verdade.
- **Admin de slots com o estado na URL e o painel no servidor.** `/admin/slots?date=&slot=` (ou `&resource=&start=&end=` para um slot novo) é a única fonte de estado, então voltar, compartilhar o link e recarregar funcionam. O painel é renderizado no servidor a partir dos `searchParams`; só o clique no mapa e os formulários são Client Components. Valores inválidos ou velhos (`date=abc`, `slot` de outro dia ou removido, `start` depois de `end`) caem nos padrões (hoje, painel de slot novo), nunca em 500. Pedido PENDING vencido aparece como "Expirada", sem ações. Quando o painel fica abaixo do mapa, uma seta redonda no canto (`panel/scroll-to-panel.tsx`) rola até ele; foi um pedido de produto, não existe no protótipo.
- **Criador do slot lido pelo modelo de leitura.** O mapa mostra quem criou o slot e quando. O `prisma-slot-board.reader.ts` (módulo `slots`) lê o nome do criador direto da tabela `user`: é um modelo de leitura que atravessa a fronteira do módulo de propósito, sem tocar nos use cases, para evitar uma consulta de usuário por slot.
- **"Atualizando ao vivo" só quando é verdade.** Com o SSE conectado a listagem diz "Atualizando ao vivo"; sem conexão (sessão encerrada ou navegador sem `EventSource`) diz "Atualizado às HH:mm", a hora da última leitura, em vez de prometer o que não está acontecendo.
- **Histórico, capacidade e sessão expirada entraram junto com as telas do PDF** (a spec os previa depois): fazem parte das telas Detalhe, Nova reserva, Listagem e Login, e deixá-los para depois obrigaria a reabrir as mesmas telas.

### Tempo real, e-mail e revalidação do cache

- **Ticket de uso único, e o navegador fala direto com a API.** O navegador nunca recebe o access token: o web pede um ticket (30 s, uso único) e o `EventSource` abre `GET /events/stream?ticket=` direto na API, sem passar pelo servidor do web, que não é bom para conexões longas. O ticket é removido dos logs de acesso. Reusar, inventar ou deixar vencer o ticket dá 401 e nenhum stream.
- **Vida máxima do stream.** O stream vive no máximo `ACCESS_TOKEN_TTL_SECONDS`; ao fim a API manda `event: expired` e fecha, e o cliente pede outro ticket (com a sessão renovada). Quem saiu para de receber eventos no máximo nesse prazo. Há heartbeat (`: ping` a cada 25 s), `retry: 3000` e no máximo 5 streams por usuário (o 6º recebe 429 `TOO_MANY_STREAMS`).
- **Payload sem dado pessoal.** O evento traz só tipo, ids e hora. O cliente reage com `router.refresh()`, e os dados chegam pelo caminho autenticado de sempre.
- **Cliente calmo.** Reconexão com backoff de 1, 2, 4, 8, 16 e 30 s (teto), com jitter de ±20%; uma `router.refresh()` por janela de 500 ms; e o refresh fica **adiado enquanto a pessoa digita** num campo dentro de `main` ou com um diálogo aberto, rodando uma vez quando ela sai do campo ou fecha o diálogo (senão a releitura apagaria o que foi digitado). Depois de reconectar o cliente relê a tela, para não perder o que passou. Um stream por aba.
- **Ticket por rota do BFF.** A spec fala em Server Action, mas Server Actions fora de formulário, junto de navegações RSC, travam de forma intermitente no build de produção. O ticket é `POST /api/realtime/ticket` (checagem de mesma origem), como as mutações do admin.
- **O webhook só invalida `slots`.** A spec cita `slots` e `reservations`, mas as leituras autenticadas de reservas são `no-store`, então não há cache de reservas para invalidar; quem atualiza essas telas é o SSE. A API chama `POST /api/revalidate` (header `x-apex-revalidate-secret`) só com `slots`; o web aceita `slots` e `resources` (lista fechada).
- **Trabalho pós-commit fora do caminho da resposta.** Depois do commit, o evento é publicado no hub de forma síncrona (em memória, no despacho pós-commit); enviar o e-mail e chamar o webhook rodam numa porta `BackgroundJobs` que registra a falha em log e é esvaziada no shutdown (`enableShutdownHooks`). A resposta HTTP não espera a Brevo (timeout de 8 s) nem o webhook (3 s, com agrupamento de 250 ms para uma rajada de eventos virar uma chamada).
- **E-mail.** `MAIL_PROVIDER=console` é o padrão: loga o e-mail com o endereço mascarado e sem corpo, e o avaliador o vê sem credenciais. Falha de envio só gera log; a reserva nunca falha por causa do e-mail. O envio real é um extra opcional (veja "Deploy e e-mail real").

### Fotos dos recursos

- **Arquivos estáticos no repositório, caminho no banco.** São 33 WebP em `apps/web/public/resources/<slug>/{cover,1,2}.webp` e `apps/web/public/terminal/{patio,saguao}.webp` (cerca de 3,5 MB). O banco guarda só o caminho (`coverImage` e `gallery` do recurso, gravados pelo seed). O Next serve e otimiza os arquivos; não há bucket, credencial nem serviço a mais para o avaliador configurar.
- **Galeria nos espaços, capa nos serviços.** Salas VIP, gates e hangares têm capa + 2 fotos; os serviços só a capa (nos cards eles usam ícone). A galeria mostra a capa primeiro e depois as demais.
- **Gerado por script, não à mão.** `pnpm photos` ([`scripts/photos/process.mjs`](scripts/photos/process.mjs)) baixa a lista aprovada em [`sources.json`](scripts/photos/sources.json), converte para WebP de 1600px de largura (qualidade 78) e aplica recortes opcionais, que tiram marcas, matrículas e rostos e fixam o quadro em 16:10. Os originais não entram no repositório.
- **Manifesto em vez de ler arquivos em execução.** O script grava [`photo-manifest.json`](apps/web/src/lib/resources/photo-manifest.json) com largura, altura, `blurDataURL` de 16px, texto alternativo e crédito de cada arquivo: o `next/image` ganha `placeholder="blur"` e cada foto tem a sua legenda, sem `sharp` nem leitura de disco a cada requisição.
- **Nunca uma imagem quebrada.** `existsInPublic` ([`photo.ts`](apps/web/src/lib/resources/photo.ts)) confere o arquivo; se faltar, a tela mostra o placeholder com a legenda. Um teste ([`photo-manifest.spec.ts`](apps/web/src/lib/resources/photo-manifest.spec.ts)) amarra arquivos, manifesto e seed e diz qual arquivo está sobrando ou faltando.
- **Licença e curadoria registradas.** Todas do Unsplash, sob a Licença Unsplash, com autor e link em [`CREDITS.md`](CREDITS.md); a escolha, foto a foto, está em [`docs/photos/candidates.md`](docs/photos/candidates.md).
- **Por que não há upload.** O PDF não pede upload, e o ADMIN cria slots, não recursos: não há tela onde uma foto nova entraria. Upload de verdade pede storage, validação de tipo e tamanho e redimensionamento, que ficam em "Com mais tempo".

### CI

- **GitHub Actions sem CD** ([`ci.yml`](.github/workflows/ci.yml)): barra o PR com formatação, lint, tipos, testes, integração com Postgres real, drift do OpenAPI ou build quebrados. O deploy é um extra opcional, então não há workflow de deploy.
- **Sem nenhum secret.** Os valores do workflow são fictícios (segredos repetitivos, que não parecem chave para scanners) e o e2e lê o resto do `apps/api/.env.test`. PR de fork roda igual a PR interno.
- **Drift do OpenAPI.** O CI regera `apps/api/openapi.json` e falha se ele mudou sem ser commitado: o contrato versionado nunca fica atrás do código.

### Banco

- **`DIRECT_URL` vs `DATABASE_URL`**: a API usa a `DATABASE_URL` (em produção, normalmente a URL com pooler) e o Prisma usa a `DIRECT_URL` (conexão direta, sem pooler) para as migrations, que precisam de uma sessão real. Localmente as duas são iguais.
- **Constraints em SQL escrito à mão** ([`0002_domain_constraints`](apps/api/prisma/migrations/0002_domain_constraints/migration.sql)): o Prisma não expressa índice parcial, exclusion constraint nem CHECK, e eles são a última camada da race condition.

## Trade-offs assumidos

- **Uma instância só.** O rate limit (throttler e balde de falhas do login), o hub de eventos do SSE e os tickets vivem em memória. A API roda em uma instância, então isso basta e evita uma dependência a mais; com várias, cada uma teria o seu limite e quem publica numa não alcançaria os streams da outra. A saída é Redis (storage do throttler e pub/sub).
- **Eventos em memória, sem outbox.** O e-mail e o webhook de revalidação rodam depois do commit; se o processo cair entre o commit e o envio, o aviso se perde. A reserva nunca fica inconsistente, só a notificação.
- **O access token continua válido até expirar (15 min) depois do logout.** É o trade-off padrão do JWT stateless: validar o token não consulta o banco. O logout revoga a família de refresh, então a sessão não se renova e morre no fim da validade do access token.
- **Reserva `CONFIRMED` sem comparecimento continua `CONFIRMED`** depois do fim do slot, e uma `PENDING` cujo slot começou continua `PENDING` no banco (a API devolve `isExpired: true` e a interface mostra "Expirada", sem ações). O PDF define exatamente cinco status; um `NO_SHOW` mudaria a máquina de estados do enunciado.
- **Janela conhecida da idempotência:** se o processo cair entre o commit da reserva e o registro da resposta, uma nova tentativa dentro dos 60 s pode duplicar a reserva. Fechar isso exige gravar a chave na mesma transação da reserva, o que pede uma fila `afterCommit`, savepoints e `lock_timeout` no insert da chave. Também **não há job de limpeza** das chaves vencidas; elas são reaproveitadas quando a mesma chave volta, e a tabela é pequena.
- **Usuários nunca são apagados, por isso os campos de ator não têm FK.** `createdById` do slot, `createdById`/`confirmedById`/`checkedInById`/`completedById`/`cancelledById` da reserva e `actorId` do histórico guardam o id sem chave estrangeira: o histórico precisa sobreviver a qualquer mudança no cadastro, e o "sistema" (cancelamento por conflito) é um ator sem usuário. Só refresh tokens e chaves de idempotência, que pertencem ao usuário, têm FK para ele (`onDelete: Cascade`).
- **O painel do admin precisa de JavaScript**: as mutações dele são rotas do BFF chamadas com `fetch` (motivo em "Web: telas e navegação"). As telas do PDF continuam funcionando com Server Actions.
- **A 404 do Detalhe da reserva responde HTTP 200.** O `loading.tsx` do Detalhe já enviou o início da resposta (streaming) antes de o `notFound()` rodar, e o status HTTP sai junto com o primeiro byte. A página renderizada é a correta; é um comportamento conhecido do Next. A galeria, sem `loading.tsx`, responde 404 de verdade.
- **Fotos no repositório** (cerca de 3,5 MB) em vez de storage externo: clonar já traz tudo, ao custo de o repositório crescer a cada foto nova.
- **Seed do Prisma em `package.json#prisma`.** Cada comando `prisma` mostra um aviso de depreciação do Prisma 7. Foi mantido de propósito: no Prisma 6.19, um `prisma.config.ts` desliga o carregamento automático do `.env`, e as migrations e o seed deixariam de achar `DATABASE_URL` e `DIRECT_URL`. A troca fica para a atualização para o Prisma 7.

## Com mais tempo

- **Outbox** para os eventos de domínio, no lugar da entrega em memória, para ter entrega garantida de e-mail e revalidação.
- **Redis** para o throttler e pub/sub para o tempo real, liberando mais de uma instância da API.
- **Rate limit por usuário em `POST /events/ticket`** e **pausar os streams em abas ocultas**: hoje uma 6ª aba segue tentando a cada 30 s e mostra "Reconectando".
- **Auto-conclusão por job** das reservas cujo horário já terminou, ou um status `NO_SHOW`.
- **Job que cancela pendentes vencidos** e outro que limpa as chaves de idempotência vencidas.
- **Override de cancelamento pelo ADMIN, com auditoria**, para além da janela de 4 h.
- **Denylist de `jti`** com TTL igual ao do access token, para o logout valer na hora.
- **E2E com Playwright**, além dos testes da API e dos de componente.
- **Multi-terminal**: mais de um terminal na mesma instalação.
- **Área de usuários e papéis (CRUD)**: uma tela só do ADMIN para criar usuários e atribuir papéis (ADMIN, AGENT, VIEWER), com trilha de auditoria de quem mudou o quê.
- **Login com Google**, planejado como a próxima fase; com a área de usuários, um ADMIN promoveria quem entrou por ele.
- **Upload de fotos pelo admin**: storage S3 (ou compatível), validação de tipo e tamanho e redimensionamento no servidor, no lugar das fotos estáticas.
- **SonarCloud** no CI (cobertura e análise estática). Ficou de fora porque exige conta e token externos, e o lint estrito e os testes já dão boa parte desse sinal.
- **Deploy público com CD** depois do CI verde.
- **Prisma 7**, com a configuração do seed migrada para `prisma.config.ts`.
- **Portal do passageiro**: login por link mágico enviado ao e-mail; ele vê as próprias reservas e pode pedir novas, que entram como `PENDING` para um agente confirmar.

## Deploy e e-mail real (extras opcionais)

O PDF não exige deploy nem e-mail real, e este repositório não traz passo a passo de hospedagem. O código já está preparado para os dois:

- **E-mail real:** `MAIL_PROVIDER=brevo`, com `BREVO_API_KEY` e um `MAIL_FROM` verificado no provedor, troca o `ConsoleMailer` pelo [`BrevoMailer`](apps/api/src/modules/notifications/infra/brevo-mailer.ts). Nada mais muda.
- **Deploy:** a API separa `DATABASE_URL` (com pooler) de `DIRECT_URL` (migrations), expõe `GET /health` com sonda do banco limitada a 2 s, e o web aceita `API_PUBLIC_URL` quando o navegador alcança a API por outra URL. O build de cada app é o `pnpm turbo build` que o CI já roda.
