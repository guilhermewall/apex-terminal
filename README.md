# Apex Terminal

[![CI](https://github.com/guilhermewall/apex-terminal/actions/workflows/ci.yml/badge.svg)](https://github.com/guilhermewall/apex-terminal/actions/workflows/ci.yml)

Sistema de reservas de um terminal de aviação executiva: salas VIP, gates, hangares e serviços de solo (combustível, catering, handling e bagagens), reservados em janelas de horário (slots) e acompanhados em um ciclo de vida completo (`PENDING → CONFIRMED → CHECKED_IN → COMPLETED`, ou `CANCELLED`).

Monorepo pnpm + Turborepo:

| Pasta                | O que é                                                                    |
| -------------------- | -------------------------------------------------------------------------- |
| `apps/api`           | API NestJS (DDD), Prisma e Postgres 16, testes com Vitest                  |
| `apps/web`           | Web Next.js 15 (App Router) e Tailwind v4, que fala com a API como BFF      |
| `packages/contracts` | Schemas Zod 4 e catálogo de erros compartilhados entre a API e o front     |
| `docs/`              | Design aprovado, tokens visuais e os planos de implementação               |

> Este README cobre a API e o web (listagem, detalhe e nova reserva, página pública e admin de slots). O restante entra nos próximos planos.

## Rodando localmente

### Pré-requisitos

- **Node 22** (a versão está no `.nvmrc`: `nvm use`).
- **pnpm 12**: `corepack enable`. A versão exata vem do campo `packageManager` do `package.json`.
- **Docker** em execução (o Postgres 16 sobe em container).

### Passo a passo

```bash
pnpm install     # dependências de todos os pacotes (já compila o packages/contracts)
pnpm setup       # cria apps/api/.env a partir do .env.example e gera os segredos
pnpm db:up       # sobe o Postgres (container, porta 5433 do host) e espera ficar saudável
pnpm db:migrate  # aplica as migrations
pnpm db:seed     # limpa os dados de domínio e recria os dados de demonstração
pnpm --filter @apex/api dev
```

A API sobe em **http://localhost:3333** e a documentação interativa (Swagger) em **http://localhost:3333/docs**. O contrato em JSON fica em `/docs-json` e versionado em [`apps/api/openapi.json`](apps/api/openapi.json). Cada rota documenta também os erros que pode devolver: o envelope único (`ErrorResponse`, o mesmo `errorResponseSchema` de `packages/contracts`) e os códigos do catálogo agrupados pelo status HTTP.

`pnpm setup` é seguro de rodar quantas vezes quiser: nunca sobrescreve um `.env` existente. Se o `.env.example` ganhou chaves novas depois que você criou o seu, ele **acrescenta só as que faltam** (gerando os segredos) e lista quais foram adicionadas, sem tocar nos valores que você já tinha.

### Credenciais do seed

Todos os usuários usam a senha **`Apex@2026!`**.

| E-mail             | Papel  | Nome           |
| ------------------ | ------ | -------------- |
| `admin@apex.dev`   | ADMIN  | Helena Duarte  |
| `agent@apex.dev`   | AGENT  | Marina Alves   |
| `agent2@apex.dev`  | AGENT  | Rafael Costa   |
| `viewer@apex.dev`  | VIEWER | Lucas Prado    |

Qual usuário usar em cada teste (QA):

| Para testar                                        | Use                                  |
| -------------------------------------------------- | ------------------------------------ |
| Reservas: criar, confirmar, check-in, concluir, cancelar | `agent@apex.dev` ou `agent2@apex.dev` (com os dois dá para simular dois agentes disputando o mesmo slot) |
| Mapa de slots (`/admin/slots`) e documento completo | `admin@apex.dev`                     |
| Só leitura (sem ações, sem `/admin/slots`, documento mascarado) | `viewer@apex.dev`        |
| Página pública de disponibilidade e galeria        | sem login: abra `/` em uma aba anônima |

Para experimentar pelo Swagger: `POST /auth/login`, copie o `accessToken` e use em **Authorize**.

### O que o seed cria

O seed é de **reset**: apaga os dados de domínio (usuários, recursos, slots, reservas, histórico, refresh tokens e chaves de idempotência) e recria tudo relativo ao momento em que roda. Rodar de novo sempre deixa o banco demonstrável, com os mesmos ids.

- 4 usuários e os 13 recursos (3 salas VIP, 3 gates, 3 hangares, combustível Jet A-1, catering de bordo, handling e bagagens).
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
pnpm --filter @apex/contracts build   # recompila os contratos depois de mexer em packages/contracts
pnpm turbo lint typecheck test         # lint, tipos e testes unitários
pnpm test:e2e                          # testes de integração (banco apex_test; o Postgres precisa estar no ar: pnpm db:up)
```

## Rodando o web

O web é um Next.js 15 (App Router) em `apps/web`. O navegador só fala com ele; o servidor do Next chama a API (BFF) e guarda os tokens em cookies httpOnly.

```bash
pnpm setup                   # cria também apps/web/.env (depois do da API)
pnpm --filter @apex/web dev  # só o web, em http://localhost:3000
pnpm dev                     # API (:3333) e web (:3000) juntos, via turbo
```

O `pnpm setup` **copia** `JWT_SECRET`, `BFF_SHARED_SECRET` e `REVALIDATE_SECRET` do `apps/api/.env` para o `apps/web/.env`: a API valida/usa os três e o web precisa dos mesmos valores (o web verifica os access tokens, assina as chamadas à API com os dois primeiros e confere o terceiro no webhook `POST /api/revalidate`). `API_URL` sai da `PORT` da API. Se o `apps/web/.env` já existe com um segredo diferente do da API, o `pnpm setup` avisa e não sobrescreve.

Como a API, o web **não sobe com a configuração inválida**: o boot lista todas as chaves ruins, o motivo e como resolver. Nenhuma variável tem prefixo `NEXT_PUBLIC_`.

| Variável            | Obrigatória / padrão      | O que é                                                                                                                                           |
| ------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `API_URL`           | **obrigatória**           | URL da API, chamada só pelo servidor do Next (`http://localhost:3333`).                                                                           |
| `API_PUBLIC_URL`    | o valor de `API_URL`      | URL da API que o **navegador** usa para o tempo real (SSE, `GET /events/stream?ticket=`). Só muda quando o navegador alcança a API por outra URL. |
| `JWT_SECRET`        | **obrigatória** (copiada) | Verifica os access tokens no middleware (mínimo 32). Igual ao da API.                                                                             |
| `BFF_SHARED_SECRET` | **obrigatória** (copiada) | Enviado no header `x-apex-bff-secret` para a API confiar no IP do cliente (mín. 32). Igual ao da API.                                             |
| `REVALIDATE_SECRET` | **obrigatória** (copiada) | Header `x-apex-revalidate-secret` que a API envia ao `POST /api/revalidate` para invalidar o cache público (mín. 16). Igual ao da API.            |
| `WEB_URL`           | **obrigatória**           | URL pública do web (`http://localhost:3000`).                                                                                                     |
| `NODE_ENV`          | `development`             | `development`, `test` ou `production`.                                                                                                            |

### BFF e cookies httpOnly

O navegador nunca vê um token. O login é uma Server Action que chama a API e grava `apex_at` (access) e `apex_rt` (refresh) em cookies `httpOnly`, `sameSite=lax`, `path=/` (e `secure` em produção). Nenhum token vai para props, `localStorage` ou URL. O middleware verifica o access token com `jose` e, perto de expirar, renova **antes** da página renderizar, reescrevendo os cookies também nos headers da mesma requisição: o Server Component já recebe o token novo. Duas requisições paralelas com o mesmo refresh (prefetch e navegação) recebem `REFRESH_TOKEN_ROTATED` na segunda; o middleware não desloga, segue com o que tem ou repete a URL com os cookies novos.

### Cache

| Dado                                      | Política                                      | Por quê                                                                                      |
| ----------------------------------------- | --------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Recursos e slots (públicos, sem token)    | `publicCache(tags)`: `revalidate: 60` + tags  | Mesmo conteúdo para todos; a tag permite revalidar sob demanda.                              |
| Reservas, histórico, `/auth/me`, mutações | `privateNoStore()`: `cache: 'no-store'`       | É dado de um usuário. Cache por tempo serviria a reserva de uma pessoa a outra.              |
| `/slots/board` e `/reservations?slotId=` (mapa e painel do admin) | `privateNoStore()`: `cache: 'no-store'` | Trazem nome do criador e pedidos de reserva: dado autenticado, sempre lido na hora. |

Dado autenticado não tem cache por tempo: a reserva muda por ação de terceiros (confirmação, cancelamento por conflito) e mostrar estado velho em uma fila de aprovação é pior que uma chamada a mais. As páginas usam `cache()` do React só para deduplicar dentro de uma requisição.

A regra é imposta em dois lugares: `apiFetch` lança erro se receber `accessToken` junto de `next.revalidate`, `next.tags` ou `force-cache`, e `cache-audit.spec.ts` falha se algum call site escolher o cache sem os helpers de `lib/api/cache-policy.ts`. Chamadas com cache compartilhado enviam só headers constantes (sem `x-request-id` nem IP do cliente, que variam por visita), senão a chave do Data Cache do Next nunca repetiria e o cache jamais daria hit.

### Server e Client Components

Tudo é Server Component, a menos que precise de estado ou de evento do navegador. Client Components: o formulário de login e o de nova reserva (estado, validação e `useActionState`), o seletor de pessoas e o de dia (`components/ui/date-nav.tsx`, interação), os filtros da listagem (escrevem na URL), o diálogo de cancelamento e as ações do detalhe (Radix Dialog, estado pendente), o menu do usuário e o link ativo da navegação (`usePathname`), as fronteiras de erro e o botão "Tentar de novo" (exigência do Next), `FreshRegion`/`stale-data` (limites de Suspense da navegação), e as peças de apoio `components/ui/dialog.tsx` (Radix Dialog), `components/reservations/list/list-skeleton.tsx`, `components/errors/current-path.tsx` (`usePathname`) e `components/errors/error-boundary-ticket.tsx` (`useRouter`, usado pelos boundaries).

Os da página pública e do admin de slots, todos por interação ou por API do navegador:

- **Página pública e galeria:** `search-form` (escreve a busca na URL), `faq` (acordeão), `availability-error` e `results-skeleton` (fallbacks que o RSC manda como referência curta) e, em `gallery/`, `mosaic` e `carousel` (abrem e rolam as fotos), `lightbox` (Radix Dialog, foco preso e teclado) e `time-picker` (a seleção do horário é estado do cliente).
- **Admin de slots:** `board-click` (o clique no mapa só reescreve a URL), `day-nav` (troca o dia), `live-proposal` (o bloco tracejado do slot novo segue o formulário), `new-slot-form`, `remove-slot-button`, `confirm-request-button` e `quick-action` (chamam as rotas do BFF e dependem de estado pendente), `panel-feedback` e `panel-focus` (guardam banner e foco fora da região que remonta a cada resposta), `panel/panel-sheet` (a folha do celular, Radix Dialog) e `panel/scroll-to-panel` (veja abaixo).

## Variáveis de ambiente

Ficam em `apps/api/.env` (criado pelo `pnpm setup`; o modelo é `apps/api/.env.example`). A API valida tudo ao subir e **não sobe com a configuração inválida**. Esta tabela é conferida por um teste contra o schema em `apps/api/src/infra/env/env.schema.ts`: uma variável nova no schema sem linha aqui quebra o build.

| Variável                      | Obrigatória / padrão                                  | O que é                                                                                                            |
| ----------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `NODE_ENV`                    | `development`                                         | Ambiente: `development`, `test` ou `production`.                                                                   |
| `PORT`                        | `3333`                                                | Porta HTTP da API.                                                                                                 |
| `DATABASE_URL`                | padrão local (`localhost:5433`); **obrigatória em produção** | URL do Postgres usada pela API em execução. Em produção pode ser a URL com pooler.                              |
| `DIRECT_URL`                  | **obrigatória** para o Prisma (migrations e seed)            | Conexão direta com o Postgres, sem pooler, usada pelas migrations. Local é igual à `DATABASE_URL`.              |
| `JWT_SECRET`                  | **obrigatória** (gerada pelo `pnpm setup`)                   | Segredo que assina os access tokens (mínimo 32 caracteres).                                                     |
| `ACCESS_TOKEN_TTL_SECONDS`    | `900`                                                        | Validade do access token, em segundos (15 min).                                                                 |
| `REFRESH_TOKEN_TTL_DAYS`      | `7`                                                          | Validade do refresh token, em dias.                                                                             |
| `REFRESH_REUSE_GRACE_SECONDS` | `10`                                                         | Janela em que um refresh recém-rotacionado ainda é aceito (corrida entre abas), em segundos.                    |
| `WEB_URL`                     | `http://localhost:3000`                                      | URL pública do front (Next.js).                                                                                 |
| `CORS_ORIGIN`                 | o valor de `WEB_URL`                                         | Origem liberada no CORS. Deve ser a origem do web: o navegador abre o `EventSource` direto na API.             |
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

| Variável       | Padrão | O que é                                                                                          |
| -------------- | ------ | ------------------------------------------------------------------------------------------------ |
| `APEX_DB_PORT` | `5433` | Porta do host para o Postgres. Ponha em `.env` na raiz: vale para o compose, o `pnpm setup` e os e2e (o container usa 5432). |
| `SEED_CONFIRM` | -      | `apex-reset` libera o seed com `NODE_ENV=production`. Sem isso o seed recusa rodar em produção. |

## Problemas comuns

**A porta 5433 já está em uso** (`port is already allocated` no `pnpm db:up`). Defina a porta uma única vez num `.env` na **raiz** do repositório (ignorado pelo git; o docker compose o lê sozinho):

```bash
echo 'APEX_DB_PORT=5434' > .env
pnpm setup      # se o apps/api/.env ainda não existe, ele já nasce com a porta 5434
pnpm db:up
```

Essa única configuração vale para `db:up`, `db:migrate`, `db:seed` e para os testes e2e (que trocam a porta de `apps/api/.env.test` sozinhos). Só o `apps/api/.env` **já existente** precisa de ajuste manual: troque `5433` por `5434` em `DATABASE_URL` e `DIRECT_URL`. Também vale `APEX_DB_PORT=5434 pnpm db:up` pontual, mas aí a porta não persiste para os outros comandos.

**A porta 3333 da API está ocupada** (`EADDRINUSE`). Mude `PORT` em `apps/api/.env` (por exemplo `PORT=3334`) e suba a API de novo.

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

**O `.env` é antigo e falta uma chave nova** (o caso acima, `BFF_SHARED_SECRET`). Rode `pnpm setup` de novo: ele acrescenta as chaves que faltam sem alterar o que você já tem.

**Quero zerar o banco local.** `docker compose down -v` apaga o container e o volume; depois `pnpm db:up && pnpm db:migrate && pnpm db:seed`. Para só refazer os dados, `pnpm db:seed` basta.

## Com mais tempo

Uma lista viva do que ficou de fora e do que viria a seguir:

- **Outbox** para os eventos de domínio, no lugar da entrega em memória. Hoje o e-mail e o webhook de revalidação rodam depois do commit, fora do caminho da resposta; se o processo cair entre o commit e o envio, o aviso se perde. O outbox daria entrega garantida.
- **Rate limit por usuário em `POST /events/ticket`** e **pausar os streams em abas ocultas**: hoje uma 6ª aba segue tentando a cada 30 s e mostra "Reconectando".
- **Redis pub/sub** para o tempo real: o hub de eventos e os tickets vivem em memória, então a API roda em uma instância só. Com Redis, várias instâncias compartilhariam o hub e os tickets.
- **Deploy e envio real pela Brevo** são extras, não requisitos deste teste. O código está pronto (`MAIL_PROVIDER=brevo` e um remetente verificado na Brevo); o provedor padrão `console` registra o e-mail (mascarado) no log, e o avaliador o vê sem credenciais.
- **Auto-conclusão por job** das reservas cujo horário já terminou (hoje uma `CONFIRMED` sem comparecimento continua `CONFIRMED`).
- **Job que cancela pendentes vencidos.** Hoje a reserva `PENDING` cujo slot já começou continua `PENDING` no banco; a API devolve `isExpired: true` e a interface mostra "Expirada", sem ações.
- **Override de cancelamento pelo ADMIN, com auditoria**, para além da janela de 4 h.
- **E2E com Playwright**, além dos testes da API e dos de componente.
- **Multi-terminal**: mais de um terminal na mesma instalação.
- **Área de usuários e papéis**: uma tela só do ADMIN para criar usuários e atribuir papéis (ADMIN, AGENT, VIEWER), com trilha de auditoria de quem mudou o quê. Ela também permite a um ADMIN promover quem entrou pelo login com Google como VIEWER.
- **Portal do passageiro**: login do passageiro por link mágico enviado ao e-mail; ele vê as próprias reservas e pode pedir novas, que entram como `PENDING` para um agente confirmar.

## Decisões e desvios do PDF

O PDF define o núcleo; o que segue foi decidido além dele ou em desacordo com ele, sempre com o motivo.

### Papéis e passageiro

**O passageiro não é usuário do sistema.** O PDF define três papéis (ADMIN, AGENT e VIEWER), e as reservas são registradas por agentes em nome de passageiros, tripulações e prestadores de serviço. O passageiro é atendido pela **página pública de disponibilidade** (sem conta) e pelos **e-mails de confirmação e cancelamento**, endereçados ao e-mail do passageiro principal (o padrão é o `ConsoleMailer`, que registra a mensagem no log da API com o endereço mascarado; com `MAIL_PROVIDER=brevo` o envio é real, veja "Tempo real, e-mail e revalidação do cache"). O VIEWER é um usuário interno de acompanhamento, não o passageiro; por isso o visitante anônimo também não é VIEWER.

| Quem                | O que pode                                                                                                                                      |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Visitante sem login | Página pública de disponibilidade e galeria dos recursos. Nenhum dado de reserva ou de passageiro.                                              |
| VIEWER              | Só leitura: lista, detalhe e histórico das reservas, com o documento mascarado. Sem ações e sem `/admin/slots`.                                 |
| AGENT               | Cria, confirma, faz check-in (de 2 h antes do início até o fim do slot), conclui e cancela reservas. Documento mascarado. Sem gestão de slots.  |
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

### Autenticação

- **`refreshToken` tem no máximo 256 caracteres** (`/auth/refresh` e `/auth/logout`, `422` acima disso): o token emitido tem bem menos, e o limite evita hashear e consultar o banco com um corpo arbitrariamente grande.
- **`POST /auth/logout` é público.** O refresh token no corpo é a credencial. Exigir o access token faria o logout falhar justamente quando ele já expirou, e o caminho "renovar para poder sair" rotacionaria a própria família que se quer revogar. A rota é idempotente: devolve 200 mesmo com um token desconhecido, sem revelar se ele existia.
- **O access token continua válido até expirar (15 min) depois do logout.** É o tradeoff padrão do JWT stateless: validar o token não consulta o banco. O logout revoga a família de refresh, então a sessão não se renova e morre no fim da validade do access token. Com mais tempo: uma denylist de `jti` com TTL igual ao do token.

### Reservas

- **Confirmar uma reserva já cancelada por conflito devolve `409 SLOT_ALREADY_BOOKED`**, e não "transição inválida". Do ponto de vista de quem clica, o que aconteceu é que outro pedido ficou com o slot; a mensagem diz isso. A causa do cancelamento é gravada de forma explícita (`cancellationCause`: `USER` ou `SLOT_CONFLICT`), nunca deduzida de quem agiu.
- **Transições de ciclo de vida travam a linha do slot e releem a reserva** (`SELECT ... FOR UPDATE` dentro da transação). Duas confirmações simultâneas para o mesmo slot se serializam, e a segunda enxerga a primeira em vez de agir sobre uma leitura velha.
- **Por que travamos a linha do slot (desvio do desenho inicial, que previa só o índice único).** A revisão achou uma atualização perdida: confirmar e cancelar a mesma reserva ao mesmo tempo liam `PENDING`, uma gravava `CANCELLED` e a outra, com a leitura velha, gravava `CONFIRMED` por cima, ressuscitando uma reserva cancelada. Constraints só impedem dois ocupantes; não impedem uma atualização perdida na mesma linha. Por isso o fluxo é: trava o slot (`FOR UPDATE`, `lock_timeout` de 5 s, que vira `409 CONCURRENT_OPERATION`), relê a reserva, decide. A criação de slots serializa pela linha do recurso: sem isso, dois `POST /slots` sobrepostos se esperam na exclusion constraint e o Postgres aborta um com deadlock (500).
- **Reserva `CONFIRMED` sem comparecimento continua `CONFIRMED` depois do fim do slot.** O PDF define exatamente cinco status; um `NO_SHOW` mudaria a máquina de estados do enunciado. Com mais tempo: um status `NO_SHOW`, ou um job que marque as reservas confirmadas cujo horário já terminou.
- **A regra de ocupação (R1) mora em `packages/contracts`** (`OCCUPYING_STATUSES` e `occupiesSlot`, ao lado do enum `ReservationStatus`). Reservations (conflito), slots (disponibilidade e painel) e o painel web falam a mesma regra; se ela ficasse no domínio de reservations, slots teria de importar reservations, invertendo a dependência natural (reservations → slots). Um teste de arquitetura impede essa importação.
- **`POST /slots` recusa slot que já começou** (`422 SLOT_IN_PAST`): um slot no passado nunca poderia ser reservado.
- **Garantias também no banco**, como defesa em profundidade atrás das regras de domínio: índice único parcial (um ocupante por slot: R1), exclusion constraint em `tstzrange` (slots sem sobreposição no recurso: R10), CHECKs (`endsAt > startsAt`; a causa do cancelamento existe se, e somente se, a reserva está cancelada). Se um bug de aplicação deixasse passar, o banco recusa.

### Idempotência de `POST /reservations`

- A chave vale **24 h** por usuário. Mesma chave e mesmo corpo devolve a resposta guardada (header `Idempotent-Replayed: true`); mesma chave com corpo diferente, `422 IDEMPOTENCY_KEY_REUSED`.
- Guarda **sucessos (2xx) e erros de domínio 4xx**. Um erro dependente do tempo, como `SLOT_NOT_AVAILABLE`, também é repetido na resposta (como faz a Stripe): o retry com a mesma chave deve dar a mesma resposta; para tentar de novo, o front gera uma chave nova.
- **5xx libera a chave** (nada é guardado): o cliente pode tentar de novo.
- Uma chave `in_progress` abandonada (processo que caiu) pode ser retomada **após 60 s**. Uma requisição paralela com a mesma chave espera até 3 s pelo resultado da primeira e depois recebe `409 CONCURRENT_OPERATION`.
- **Ainda não há job de limpeza** das chaves vencidas; elas são reaproveitadas quando a mesma chave volta, e a tabela é pequena.
- **Janela conhecida:** se o processo cair entre o commit da reserva e o registro da resposta, uma nova tentativa dentro dos 60 s pode duplicar a reserva. Fechar isso exige gravar a chave na mesma transação da reserva, o que pede uma fila `afterCommit`, savepoints e `lock_timeout` no insert da chave. Fica como "com mais tempo".

### Rate limit

- Nas rotas de auth, por **IP do cliente**. O tráfego chega pelo BFF (o servidor do front), então o IP real viaja num header, e só é aceito quando acompanhado do `BFF_SHARED_SECRET` (comparação em tempo constante); sem o segredo, usa-se o IP da conexão. Do contrário qualquer cliente forjaria o próprio balde.
- No login há um segundo balde **por e-mail** que conta **só as falhas** (`INVALID_CREDENTIALS`): segura quem tenta adivinhar a senha de uma conta mesmo vindo de vários IPs, sem bloquear várias pessoas entrando certo na mesma conta de demonstração. Atingido o limite, o e-mail fica bloqueado até a janela (aberta pela primeira falha) fechar, inclusive para a senha certa. Um login certo não zera o balde, para um acerto no meio não devolver tentativas a quem está adivinhando. Cada tentativa reserva a vaga antes de conferir a senha e a devolve se o resultado não for falha de credencial; assim tentativas simultâneas não passam todas pela checagem antes de alguma ser contada. O balde por IP continua contando toda requisição.
- **Os contadores ficam em memória e valem para uma instância.** A API roda em uma só, então isso basta e evita uma dependência a mais. Com várias instâncias, cada uma teria o seu limite: aí o throttler passa a usar storage Redis (e o balde de falhas do login, o mesmo Redis).

### Web

- **Tokens só em cookies httpOnly, via BFF, com refresh no middleware.** Um token em JavaScript do navegador é roubável por XSS. O refresh no middleware (reescrevendo os headers da própria requisição) evita o "primeiro clique depois de expirar dá erro"; o `REFRESH_TOKEN_ROTATED` de requisições paralelas não derruba a sessão.
- **Cache público só sem token, e com headers constantes.** Dado por usuário nunca entra no cache compartilhado (erro em tempo de execução e teste de auditoria); chamadas cacheáveis não mandam `x-request-id` nem IP para a chave do Next ser estável. Tabela em "Cache" acima.
- **São Paulo em todo lugar.** Datas, filtro de dia e "hoje" usam `America/Sao_Paulo`, nunca o fuso da máquina: um slot às 22:30 de Brasília aparece em hoje, às 22:30, e não à 01:30 do dia seguinte.
- **Uma `Idempotency-Key` por montagem do formulário** de nova reserva, mais o botão desabilitado no envio: o clique duplo cria uma reserva só. Para tentar de novo depois de um erro de domínio, o formulário gera outra chave.
- **Navegação em produção com contorno (React/Flight 19.2).** No build de produção, uma transição de navegação às vezes nunca terminava por causa da divisão de linhas RSC no Flight do React 19.2. O contorno (um limite de Suspense novo por resposta) está descrito nos comentários do topo de `apps/web/src/app/(app)/reservations/page.tsx` e de `apps/web/src/app/(app)/reservations/[id]/fresh-region.tsx`. **Qualquer atualização de Next ou React deve repetir a sonda de navegação em produção** (`next build && next start`, navegar entre listagem e detalhe) antes de remover ou confiar no contorno. O mesmo padrão vale para `/` (a busca navega com outros `searchParams`) e para `/admin/slots` (o clique no mapa): a banda fica fora do Suspense e a região de dados num `<Suspense key>` novo a cada resposta.
- **Mutações do admin via rotas do BFF.** Criar e remover slot, confirmar pedido, check-in e concluir não são Server Actions: os botões do painel chamam `fetch` em rotas do BFF (`POST /api/admin/slots`, `DELETE /api/admin/slots/{id}`, `PATCH /api/admin/reservations/{id}/(confirm|check-in|complete)`), que respondem JSON. Com a resposta, o cliente navega com `router.replace(href, { scroll: false })`, a mesma chamada do clique no mapa, ou relê a página com `router.refresh()` (check-in, concluir e as recusas 409/422/404, que já revalidaram).
  - **Por quê:** no build de produção (Next 15.5, React 19.2), a resposta de uma Server Action junto com a região de Suspense com chave da página travava a navegação seguinte: ela não terminava e não destravava. Redirect dentro da action, `router.replace` numa transição, `router.replace` num `setTimeout` e um "empurrão" periódico reproduziram o problema. A navegação do clique no mapa, sem resposta de action, nunca reproduziu. A rota do BFF tira a resposta da action do caminho.
  - **O que as rotas fazem:** o mesmo núcleo das actions (sessão pelos cookies httpOnly, validação Zod, mapeamento de erro único, `revalidateTag('slots')` e `revalidatePath`, chamada sem cache compartilhado). Elas conferem a origem (`Sec-Fetch-Site`/`Origin`), já que a proteção de CSRF das Server Actions não vale para rotas. Sem sessão, respondem o login "expirado" no JSON e o cliente navega. O middleware também passa por `/api/admin` para renovar o access token, sem redirecionar.
  - **O limite:** as actions do Plano 2 (login, logout, nova reserva e Detalhe) continuam Server Actions. O painel do admin precisa de JavaScript: sem ele os botões não enviam nada.
- **Página pública com cache compartilhado.** `/` e `/resources/[slug]` são Server Components que só falam com endpoints públicos (`/resources`; `/slots?availability=free` na home e `/slots?availability=all` na galeria) via `publicCache` (revalidate de 60 s, tags `slots` e `resources`), então todo visitante reaproveita a mesma resposta. Nunca chamam `/reservations*` nem `/slots/board`: o único dado de ocupação é o booleano `available`, e nenhum nome, código APX ou contagem de pendentes chega ao HTML. A data da busca vale de hoje até hoje + 90 dias; fora disso cai em hoje, como qualquer valor inválido (sem o teto, cada data da URL seria uma chave de cache nova e um visitante anônimo poderia furar o cache). Se a busca não tem horário no dia pedido, a página procura o **próximo horário livre em até 7 dias** e oferece ir até ele.
- **Visitante, staff e VIEWER no botão de reservar.** A sessão é só verificada na página pública (sem refresh: o middleware não cobre `/` nem `/resources`; token expirado vale como visitante) e decide só o destino do horário: o visitante vai para `/login?next=<nova reserva>`, AGENT e ADMIN direto para `/reservations/new?slotId=…&partySize=…`, e o VIEWER vê os horários sem link e a nota "Seu acesso é só de leitura.", porque o visitante anônimo não é VIEWER.
- **Galeria como página, não como intercepting route.** O protótipo mostra a galeria sobre a home, mas uma rota interceptada seria um segundo caminho de navegação RSC, sujeito ao travamento de produção descrito acima. A galeria é uma página própria (`/resources/[slug]`); "Fechar" e "Voltar" levam à home com a busca de origem. Fica sem `loading.tsx` de propósito: com ele o 200 sairia antes do `notFound()` e um slug desconhecido não seria 404 de verdade.
- **Admin de slots com o estado na URL e o painel no servidor.** `/admin/slots?date=&slot=` (ou `&resource=&start=&end=` para um slot novo) é a única fonte de estado, então voltar, compartilhar o link e recarregar funcionam. O painel é renderizado no servidor a partir dos `searchParams`; só o clique no mapa e os formulários são Client Components. Valores inválidos ou velhos (`date=abc`, `slot` de outro dia ou removido, `start` depois de `end`) caem nos padrões (hoje, painel de slot novo), nunca em 500. Pedido PENDING vencido aparece como "Expirada", sem ações. Quando o painel fica abaixo do mapa, uma seta redonda no canto (`panel/scroll-to-panel.tsx`) rola até ele; foi um pedido de produto, não existe no protótipo.
- **Criador do slot lido pelo modelo de leitura.** O mapa mostra quem criou o slot e quando; o `GET /slots/board` devolve `createdAt` e `createdBy { id, name }`, lidos no mesmo leitor que monta o board, em vez de uma consulta de usuário por slot no web.
- **Leitor do board cruza o módulo de propósito.** O `prisma-slot-board.reader.ts` (módulo `slots`) lê o nome do criador direto da tabela `user`: é um modelo de leitura que atravessa a fronteira do módulo, sem tocar nos use cases, para evitar uma consulta de usuário por slot.
- **"Atualizado às HH:mm" no lugar de "ao vivo".** Sem tempo real não dá para prometer "ao vivo"; o rótulo diz a hora da última leitura. Com o SSE a listagem passou a mostrar "Atualizando ao vivo"; sem conexão (sessão encerrada ou navegador sem `EventSource`) o texto honesto "Atualizado às HH:mm" continua valendo.
- **A 404 do Detalhe da reserva responde HTTP 200.** Só os segmentos com `loading.tsx` têm isso (o Detalhe): o `loading.tsx` já enviou o início da resposta (streaming) antes de o `notFound()` rodar, e o status HTTP sai junto com o primeiro byte. A página renderizada é a correta (com o aviso de "não encontrado"); é um comportamento conhecido do Next, não um erro de roteamento. A galeria `/resources/[slug]` não tem `loading.tsx` e responde 404 de verdade.
- **Histórico, capacidade e sessão expirada vieram para o Plano 2** (a spec os previa no Plano 3): fazem parte das telas Detalhe, Nova reserva, Listagem e Login, e deixá-los para depois obrigaria a reabrir as mesmas telas. O web usa `GET /slots?availability=all` para mostrar horários ocupados como indisponíveis.

### Tempo real, e-mail e revalidação do cache

- **Ticket de uso único, e o navegador fala direto com a API.** O navegador nunca recebe o access token: o web pede um ticket (30 s, uso único) e o `EventSource` abre `GET /events/stream?ticket=` direto na API, sem passar pelo servidor do web, que não é bom para conexões longas. O ticket é removido dos logs de acesso. Reusar, inventar ou deixar vencer o ticket dá 401 e nenhum stream.
- **Vida máxima do stream.** O stream vive no máximo `ACCESS_TOKEN_TTL_SECONDS`; ao fim a API manda `event: expired` e fecha, e o cliente pede outro ticket (com a sessão renovada). Quem saiu para de receber eventos no máximo nesse prazo. Há heartbeat (`: ping` a cada 25 s), `retry: 3000` e no máximo 5 streams por usuário (o 6º recebe 429 `TOO_MANY_STREAMS`).
- **Payload sem dado pessoal.** O evento traz só tipo, ids e hora. O cliente reage com `router.refresh()`, e os dados chegam pelo caminho autenticado de sempre.
- **Cliente calmo.** Reconexão com backoff de 1, 2, 4, 8, 16 e 30 s (teto), com jitter de ±20%; uma `router.refresh()` por janela de 500 ms; e o refresh fica **adiado enquanto a pessoa digita** num campo dentro de `main` ou com um diálogo aberto, rodando uma vez quando ela sai do campo ou fecha o diálogo (senão a releitura apagaria o que foi digitado). Depois de reconectar o cliente relê a tela, para não perder o que passou. O indicador da listagem diz "Atualizando ao vivo", "Reconectando" ou "Atualizado às HH:mm" conforme a conexão. Um stream por aba.
- **R1: ticket por rota do BFF.** A spec fala em Server Action, mas o Plano 3 mostrou que Server Actions fora de formulário, junto de navegações RSC, travam de forma intermitente no build de produção. O ticket é `POST /api/realtime/ticket` (checagem de mesma origem), como as mutações do admin.
- **R2: o webhook só invalida `slots`.** A spec cita `slots` e `reservations`, mas as leituras autenticadas de reservas são `no-store`, então não há cache de reservas para invalidar; quem atualiza essas telas é o SSE. A API chama `POST /api/revalidate` (header `x-apex-revalidate-secret`) só com `slots`; o web aceita `slots` e `resources` (lista fechada).
- **Trabalho pós-commit fora do caminho da resposta.** Depois do commit, o evento é publicado no hub de forma síncrona (em memória, no despacho pós-commit); enviar o e-mail e chamar o webhook rodam numa porta `BackgroundJobs` que registra a falha em log e é esvaziada no shutdown (`enableShutdownHooks`). A resposta HTTP não espera a Brevo (timeout de 8 s) nem o webhook (3 s, com agrupamento de 250 ms para uma rajada de eventos virar uma chamada). A falta de garantia de entrega é o que o outbox resolveria (veja "Com mais tempo").
- **Uma instância só.** O hub de eventos e os tickets vivem em memória; com mais de uma instância, quem publica numa não alcança os streams da outra. Com mais tempo, Redis pub/sub.
- **E-mail.** `MAIL_PROVIDER=console` é o padrão: loga o e-mail com o endereço mascarado e sem corpo. Com `brevo`, o remetente (`MAIL_FROM`) precisa estar verificado na conta da Brevo. Falha de envio só gera log; a reserva nunca falha por causa do e-mail. Enviar de verdade é opcional neste teste.

### Banco

- **`DIRECT_URL` vs `DATABASE_URL`**: a API usa a `DATABASE_URL` (em produção, normalmente a URL com pooler) e o Prisma usa a `DIRECT_URL` (conexão direta, sem pooler) para as migrations, que precisam de uma sessão real. Localmente as duas são iguais.
- O `package.json#prisma.seed` mostra um aviso de depreciação do Prisma 7 em cada comando `prisma`; é inofensivo, e a migração para `prisma.config.ts` fica para quando o Prisma 7 entrar.
