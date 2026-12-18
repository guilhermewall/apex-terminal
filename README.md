# Apex Terminal

Sistema de reservas de um terminal de aviação executiva: salas VIP, gates, hangares e serviços de solo (combustível, catering, handling e bagagens), reservados em janelas de horário (slots) e acompanhados em um ciclo de vida completo (`PENDING → CONFIRMED → CHECKED_IN → COMPLETED`, ou `CANCELLED`).

Monorepo pnpm + Turborepo:

| Pasta                | O que é                                                                    |
| -------------------- | -------------------------------------------------------------------------- |
| `apps/api`           | API NestJS (DDD), Prisma e Postgres 16, testes com Vitest                  |
| `packages/contracts` | Schemas Zod 4 e catálogo de erros compartilhados entre a API e o front     |
| `docs/`              | Design aprovado, tokens visuais e os planos de implementação               |

> Este README cobre a API, que é o que existe até aqui. O front (Next.js) e o restante entram nos próximos planos.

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

O `pnpm setup` **copia** `JWT_SECRET` e `BFF_SHARED_SECRET` do `apps/api/.env` para o `apps/web/.env`: a API valida os dois e o web precisa dos mesmos valores (o web verifica os access tokens e assina as chamadas à API com eles). `API_URL` sai da `PORT` da API. Se o `apps/web/.env` já existe com um segredo diferente do da API, o `pnpm setup` avisa e não sobrescreve.

Como a API, o web **não sobe com a configuração inválida**: o boot lista todas as chaves ruins, o motivo e como resolver. Nenhuma variável tem prefixo `NEXT_PUBLIC_`.

| Variável            | Obrigatória / padrão          | O que é                                                                                  |
| ------------------- | ----------------------------- | ---------------------------------------------------------------------------------------- |
| `API_URL`           | **obrigatória**               | URL da API, chamada só pelo servidor do Next (`http://localhost:3333`).                  |
| `JWT_SECRET`        | **obrigatória** (copiada)     | Verifica os access tokens no middleware (mínimo 32). Igual ao da API.                    |
| `BFF_SHARED_SECRET` | **obrigatória** (copiada)     | Enviado no header `x-apex-bff-secret` para a API confiar no IP do cliente (mín. 32). Igual ao da API. |
| `WEB_URL`           | **obrigatória**               | URL pública do web (`http://localhost:3000`).                                            |
| `NODE_ENV`          | `development`                 | `development`, `test` ou `production`.                                                   |

## Variáveis de ambiente

Ficam em `apps/api/.env` (criado pelo `pnpm setup`; o modelo é `apps/api/.env.example`). A API valida tudo ao subir e **não sobe com a configuração inválida**. Esta tabela é conferida por um teste contra o schema em `apps/api/src/infra/env/env.schema.ts`: uma variável nova no schema sem linha aqui quebra o build.

| Variável                      | Obrigatória / padrão                                  | O que é                                                                                                            |
| ----------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `NODE_ENV`                    | `development`                                         | Ambiente: `development`, `test` ou `production`.                                                                   |
| `PORT`                        | `3333`                                                | Porta HTTP da API.                                                                                                 |
| `DATABASE_URL`                | padrão local (`localhost:5433`); **obrigatória em produção** | URL do Postgres usada pela API em execução. Em produção pode ser a URL com pooler.                         |
| `DIRECT_URL`                  | **obrigatória** para o Prisma (migrations e seed)     | Conexão direta com o Postgres, sem pooler, usada pelas migrations. Local é igual à `DATABASE_URL`.                  |
| `JWT_SECRET`                  | **obrigatória** (gerada pelo `pnpm setup`)            | Segredo que assina os access tokens (mínimo 32 caracteres).                                                        |
| `ACCESS_TOKEN_TTL_SECONDS`    | `900`                                                 | Validade do access token, em segundos (15 min).                                                                    |
| `REFRESH_TOKEN_TTL_DAYS`      | `7`                                                   | Validade do refresh token, em dias.                                                                                |
| `REFRESH_REUSE_GRACE_SECONDS` | `10`                                                  | Janela em que um refresh recém-rotacionado ainda é aceito (corrida entre abas), em segundos.                       |
| `WEB_URL`                     | `http://localhost:3000`                               | URL pública do front (Next.js).                                                                                    |
| `CORS_ORIGIN`                 | o valor de `WEB_URL`                                  | Origem liberada no CORS.                                                                                           |
| `MAIL_PROVIDER`               | `console`                                             | `console` só registra o e-mail no log; `brevo` envia de verdade (exige `BREVO_API_KEY`).                           |
| `BREVO_API_KEY`               | obrigatória só com `MAIL_PROVIDER=brevo`              | Chave da API do provedor de e-mail.                                                                                |
| `MAIL_FROM`                   | `nao-responda@apex.dev`                               | Remetente dos e-mails.                                                                                             |
| `REVALIDATE_SECRET`           | **obrigatória** (gerada pelo `pnpm setup`)            | Segredo compartilhado com o front para revalidar o cache (mínimo 16 caracteres).                                   |
| `BFF_SHARED_SECRET`           | **obrigatória** (gerada pelo `pnpm setup`)            | Segredo que o BFF envia à API para ela confiar no IP do cliente no rate limit (mínimo 32). O front usa o mesmo.    |
| `AUTH_RATE_LIMIT`             | `10`                                                  | Requisições por janela, por IP, nas rotas de auth.                                                                 |
| `AUTH_RATE_TTL_SECONDS`       | `60`                                                  | Duração da janela do rate limit, em segundos.                                                                      |
| `LOGIN_EMAIL_RATE_LIMIT`      | `5`                                                   | Falhas de login (credenciais inválidas) por janela para o mesmo e-mail; login certo não conta.                    |
| `LOG_LEVEL`                   | `info`                                                | Nível de log: `fatal`, `error`, `warn`, `info`, `debug`, `trace` ou `silent`.                                      |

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

## Decisões e desvios do PDF

O PDF define o núcleo; o que segue foi decidido além dele ou em desacordo com ele, sempre com o motivo.

### Endpoints além do PDF

- **`GET /resources/:idOrSlug`**: o detalhe do recurso aceita o id ou o slug, porque a página pública do recurso usa o slug na URL e o restante da API trabalha com o id; assim o front não precisa de uma consulta extra de tradução.
- **`DELETE /slots/:id`**: o PDF cria slots mas não os remove; sem isso o ADMIN não corrige um slot criado errado. É remoção lógica (`deletedAt`) e só vale enquanto o slot não tem reservas ativas (R11, `SLOT_HAS_RESERVATIONS`).
- **`GET /slots/board`**: o mapa do dia do ADMIN (slots por recurso com status agregado e quantos pedidos pendentes). Montá-lo no cliente a partir de `/slots` e `/reservations` custaria uma consulta por recurso.
- **`GET /slots/:id` (público) e `GET /slots?availability=all`**: o protótipo mostra horários já confirmados como indisponíveis, e o login com `next=/reservations/new?slotId=…` precisa mostrar recurso e horário de um slot conhecido só pelo id. A API expõe só o booleano `available`, nunca quem reservou: o leitor conta os ocupantes (`OCCUPYING_STATUSES`) sem selecionar nenhuma coluna de reserva ou passageiro. O padrão de `/slots` continua `free`, então o contrato antigo não muda. `GET /slots/:id` devolve também o slot que já começou (com `available: false`, para a tela ainda mostrar o que a pessoa ia reservar); removido ou inexistente é `404 SLOT_NOT_FOUND`, e um id que não é UUID também (nunca 500). `slotResponse` ganhou `available`; o slot embutido na reserva e a resposta de `POST /slots` usam `slotSummary`, sem o campo, porque ali "disponível" não faz sentido.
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
- **Os contadores ficam em memória e valem para uma instância.** O deploy roda uma só, então isso basta e evita uma dependência a mais. Com várias instâncias, cada uma teria o seu limite: aí o throttler passa a usar storage Redis (e o balde de falhas do login, o mesmo Redis).

### Banco

- **`DIRECT_URL` vs `DATABASE_URL`**: a API usa a `DATABASE_URL` (em produção, normalmente a URL com pooler) e o Prisma usa a `DIRECT_URL` (conexão direta, sem pooler) para as migrations, que precisam de uma sessão real. Localmente as duas são iguais.
- O `package.json#prisma.seed` mostra um aviso de depreciação do Prisma 7 em cada comando `prisma`; é inofensivo, e a migração para `prisma.config.ts` fica para quando o Prisma 7 entrar.
