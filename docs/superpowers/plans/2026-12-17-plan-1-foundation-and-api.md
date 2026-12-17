# Plano 1: Fundação e API, plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development ou superpowers:executing-plans para implementar este plano tarefa a tarefa. Os passos usam checkbox (`- [ ]`) para acompanhamento.

**Objetivo:** monorepo funcionando com `packages/contracts` e a API NestJS completa do núcleo: domínio DDD, regras R1–R12, auth com refresh, slots, reservas, histórico, Swagger, seed e testes unitários e de integração. Tudo verde no `pnpm turbo test`.

**Arquitetura:**
- Monorepo pnpm + Turborepo.
- A API segue a estrutura DDD do PDF por módulo (`reservations`, `slots`, `identity`, `notifications`). Domínio e aplicação são TypeScript puro com `Either`; o Nest e o Prisma vivem só em `infra/` e `interfaces/`.
- O Postgres garante a R1 (índice único parcial) e a R10 (exclusion constraint).
- Os domain events são despachados em duas fases: pré-commit (histórico) e pós-commit (log e e-mail).

**Stack:**
- Node 22, pnpm 12 (fixado em `packageManager`), Turborepo 2, TypeScript 5 strict;
- NestJS 11, Prisma 6, PostgreSQL 16, Zod 4;
- Vitest 3 + unplugin-swc, supertest;
- bcryptjs, jose, nestjs-pino, @nestjs/throttler, helmet, @nestjs/swagger.

**Spec:** `docs/superpowers/specs/2026-12-17-apex-terminal-design.md` (leia as seções 3, 6, 7, 8 e 11 antes de começar).

**Sequência de planos:**
1. Este plano.
2. Web núcleo do PDF: login, BFF e middleware, listagem, nova reserva, detalhe, erros e cache.
3. Extras de produto: página pública e galeria, admin slots com painel contextual, histórico e capacidade na interface, sessão expirada.
4. Tempo real e notificações: SSE com ticket, `BrevoMailer`, webhook de revalidação.
5. Fotos, CI/CD, deploy e README final.
6. Google login.

## Restrições globais

- **TypeScript:** `strict: true` em todos os pacotes. Sem `any` implícito; `any` explícito só em adaptadores de bibliotecas, com comentário.
- **Domínio e aplicação puros:** arquivos em `apps/api/src/core/**` e `apps/api/src/modules/*/domain/**` **não importam** `@nestjs/*`, `@prisma/client` nem `prisma`. Um teste de arquitetura verifica isso (Tarefa 4).
- **Estrutura de pastas do PDF** em cada módulo:
  - `domain/<agregado>/enterprise/entities/`
  - `domain/<agregado>/application/use-cases/`
  - `domain/<agregado>/application/use-cases/errors/`
  - `domain/<agregado>/application/repositories/`
  - `infra/database/repositories/`
  - `infra/database/mappers/`
  - `interfaces/http/controllers/`
  - `interfaces/http/presenters/`
- **Um controller por endpoint:** uma classe por arquivo, `<acao>-<recurso>.controller.ts`.
- **Use cases retornam `Either<DomainError, T>`.** Erros esperados nunca são lançados com `throw`.
- **Mensagens e textos ao usuário em pt-BR.** Os identificadores de código ficam em inglês.
- **Datas:** tudo em UTC no banco e na API. O filtro `date=YYYY-MM-DD` é o dia em `America/Sao_Paulo`.
- **Erros HTTP:** sempre no formato `{ statusCode, code, message, fields? }`, com `code` do catálogo `ErrorCode` de `@apex/contracts`.
- **Commits:** Conventional Commits, um por tarefa no mínimo, terminando com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Senha do seed** para todos os usuários: `Apex@2026!`.
- **Portas locais:** API em `3333`, Postgres na porta do host `5433` (configurável por `APEX_DB_PORT`; o container usa 5432). Bancos `apex` (dev) e `apex_test` (testes).

## Foco de revisão

1. **Fronteira de fuso no filtro de data.** `date=2026-12-17` inclui um slot às 23:30 de Brasília (02:30Z do dia 18) e exclui um às 21:30 de Brasília do dia 16 (00:30Z do dia 17). Teste na Tarefa 11.
2. **Fronteira das 4h.** Cancelar exatamente em `startsAt − 4h` é permitido; 1 ms depois é recusado. Teste na Tarefa 6.
3. **Mesmo `Idempotency-Key` enviado duas vezes em paralelo** cria exatamente uma reserva, e as duas respostas carregam o mesmo `id`. Teste na Tarefa 14.
4. **Página além da última** (`page=99`) devolve `data: []` com `meta` correta, e não 500. `pageSize=51` devolve 422. Testes nas Tarefas 2 e 14.
5. **Access token expirado** devolve 401 com `code: "TOKEN_EXPIRED"`, distinto de `UNAUTHENTICATED`. O front depende disso para tentar o refresh. Teste na Tarefa 12.

---

## Estrutura de arquivos (visão geral)

```
package.json, pnpm-workspace.yaml, turbo.json, tsconfig.base.json, eslint.config.mjs, .prettierrc, .editorconfig, .nvmrc, .gitignore, docker-compose.yml, docker/postgres-init.sql
packages/contracts/
  src/index.ts, enums.ts, error-codes.ts, common.ts (pagination, error response, date, id)
  src/auth.ts, resources.ts, slots.ts, reservations.ts, passenger.ts
  test/*.test.ts
apps/api/
  src/main.ts, app.module.ts
  src/core/            either.ts, entities/{entity,aggregate-root,unique-entity-id}.ts, errors/domain-error.ts,
                       events/{domain-event,domain-events}.ts, types/actor.ts, ports/{date-provider,transaction-manager}.ts
  src/infra/env/       env.schema.ts, env.module.ts
  src/infra/database/  prisma.service.ts, prisma-transaction-manager.ts, database.module.ts
  src/infra/http/      zod-validation.pipe.ts, api-zod.decorators.ts, domain-error.filter.ts, error-status.map.ts,
                       auth/{jwt-auth.guard,roles.guard,public.decorator,roles.decorator,current-user.decorator}.ts
  src/infra/logging/   logging.module.ts
  src/modules/slots/        (domain/slot/..., infra/..., interfaces/...)
  src/modules/reservations/ (domain/reservation/..., infra/..., interfaces/...)
  src/modules/identity/     (domain/user/..., infra/..., interfaces/...)
  src/modules/notifications/ (domain/mailer.ts, infra/console-mailer.ts)
  src/modules/health/       health.controller.ts
  prisma/schema.prisma, prisma/migrations/**, prisma/seed.ts
  scripts/export-openapi.ts
  test/unit/**  (ao lado dos módulos: *.spec.ts) · test/integration/** (*.e2e-spec.ts) · test/factories/** · test/in-memory/** · test/fakes/**
  vitest.config.ts, vitest.config.e2e.ts, test/setup-e2e.ts
```

Testes unitários ficam ao lado do código (`*.spec.ts`). Integração em `apps/api/test/integration/*.e2e-spec.ts`. Repositórios em memória, fakes e factories em `apps/api/test/`.

---

### Task 1 (Tarefa 1): Esqueleto do monorepo e Postgres local

**Arquivos:**
- Criar: `package.json`, `pnpm-workspace.yaml`, `turbo.json`, `tsconfig.base.json`, `eslint.config.mjs`, `.prettierrc`, `.editorconfig`, `.nvmrc` (`22`), `.gitignore`, `docker-compose.yml`, `docker/postgres-init.sql`, `packages/tsconfig/package.json`

**Interfaces:**
- Produz:
  - scripts na raiz: `dev`, `build`, `lint`, `typecheck`, `test`, `test:e2e`, `db:up` (`docker compose up -d`), `db:migrate`, `db:seed`, `db:reset`;
  - tarefas do turbo com os mesmos nomes;
  - workspaces `apps/*` e `packages/*`.

- [ ] **Passo 1: Criar os arquivos de configuração.**
  - O `docker-compose.yml` tem o serviço `postgres` com a imagem `postgres:16-alpine`, a porta `${APEX_DB_PORT:-5433}:5432`, `POSTGRES_USER=apex`, `POSTGRES_PASSWORD=apex`, `POSTGRES_DB=apex`, um volume nomeado e um healthcheck com `pg_isready`.
  - O `docker/postgres-init.sql` faz `CREATE DATABASE apex_test;` e é montado em `/docker-entrypoint-initdb.d/`.
  - O `turbo.json` define `build` (`dependsOn: ["^build"]`, `outputs: ["dist/**", ".next/**"]`), `typecheck` e `lint` (dependendo de `^build`), `test` e `test:e2e` (`cache: false` para e2e) e `dev` (`persistent: true`, `cache: false`).
- [ ] **Passo 2: Verificar.** Rodar `pnpm install && pnpm db:up && docker compose exec postgres psql -U apex -lqt | cut -d '|' -f1 | grep -w apex_test`. Esperado: imprime `apex_test`.
- [ ] **Passo 3: Commit.** `chore: scaffold pnpm + turborepo monorepo with local postgres`

---

### Task 2 (Tarefa 2): `packages/contracts`: enums, erros e schemas Zod 4

**Arquivos:**
- Criar:
  - `packages/contracts/package.json` (`"name": "@apex/contracts"`, build com `tsup` para ESM + CJS + d.ts, `exports` apontando para `dist`);
  - `tsconfig.json`, `vitest.config.ts`;
  - `src/{index,enums,error-codes,common,passenger,auth,resources,slots,reservations}.ts`.
- Testes: `packages/contracts/test/{passenger,reservations,common}.test.ts`

**Interfaces:**
- Produz (exportado de `@apex/contracts`):
  - `Role = z.enum(['ADMIN','AGENT','VIEWER'])`
  - `ReservationStatus = z.enum(['PENDING','CONFIRMED','CHECKED_IN','COMPLETED','CANCELLED'])`
  - `ResourceType = z.enum(['VIP_LOUNGE','GATE','HANGAR','FUEL','CATERING','HANDLING'])`
  - `SlotBoardStatus = z.enum(['FREE','PENDING','CONFIRMED','CHECKED_IN','COMPLETED','CANCELLED'])`
  - `ErrorCode`: objeto `as const` com as chaves `VALIDATION_ERROR, UNAUTHENTICATED, TOKEN_EXPIRED, INVALID_CREDENTIALS, INVALID_REFRESH_TOKEN, REFRESH_TOKEN_ROTATED, FORBIDDEN_ACTION, RESERVATION_NOT_FOUND, SLOT_NOT_FOUND, RESOURCE_NOT_FOUND, SLOT_ALREADY_BOOKED, SLOT_NOT_AVAILABLE, SLOT_ALREADY_STARTED, SLOT_OVERLAP, SLOT_HAS_RESERVATIONS, INVALID_STATUS_TRANSITION, RESERVATION_IMMUTABLE, CANCELLATION_WINDOW_CLOSED, CHECK_IN_WINDOW, RESERVATION_NOT_STARTED, PARTY_SIZE_EXCEEDS_CAPACITY, PARTY_SIZE_REQUIRED, IDEMPOTENCY_KEY_REUSED, RATE_LIMITED, INTERNAL_ERROR`, e o tipo `ErrorCode`.
  - `errorResponseSchema = z.object({ statusCode: z.number(), code: z.string(), message: z.string(), fields: z.array(z.object({ field: z.string(), message: z.string() })).optional() })`
  - `paginationQuery`: `page` com coerce int ≥ 1 e default 1; `pageSize` com coerce int de 1 a 50 e default 10.
  - `paginated(itemSchema)`, que devolve `{ data: itemSchema[], meta: { page, pageSize, total, totalPages } }`.
  - `localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)`
  - `passengerInput = { fullName (2..120), document (CPF válido com 11 dígitos, pontuado ou não, OU passaporte /^[A-Z0-9]{6,9}$/i), email, aircraftRegistration? (/^[A-Z]{2}-[A-Z0-9]{3,4}$/i) }`
  - `loginBody { email, password min 8 }`, `refreshBody { refreshToken }`, `authTokensResponse { accessToken, refreshToken, user: { id, name, email, role } }`, `meResponse`
  - `resourceResponse { id, slug, name, type, capacity: number|null, capacityLabel: string|null, location, description, amenities: string[], coverImage, gallery: string[] }`
  - `listSlotsQuery { date: localDate, resourceType?, resourceId?, partySize? (coerce int 1..50) }`
  - `slotResponse { id, resourceId, startsAt, endsAt }` (datetime ISO)
  - `slotBoardQuery { date }`; `slotBoardResponse { date, resources: [{ resource: resourceResponse, slots: [{ id, startsAt, endsAt, status: SlotBoardStatus, pendingCount, reservationId: string|null }] }] }`
  - `createSlotBody { resourceId: uuid, startsAt: datetime, endsAt: datetime }`, com refine `endsAt > startsAt` (mensagem "O fim precisa ser depois do início.", campo `endsAt`)
  - `createReservationBody { slotId: uuid, partySize?: int 1..50, passenger: passengerInput, notes?: string max 500 }`
  - `listReservationsQuery = paginationQuery.extend({ status?: ReservationStatus, date?: localDate, slotId?: uuid })`
  - `cancelReservationBody { reason?: string max 300 }`
  - `reservationResponse { id, code, status, isExpired: boolean, partySize: number|null, notes: string|null, passenger: { fullName, document (já mascarado pelo servidor), email, aircraftRegistration: string|null }, slot: slotResponse, resource: resourceResponse, createdBy: { id, name }, cancellationReason: string|null, createdAt, updatedAt, confirmedAt, checkedInAt, completedAt, cancelledAt }`
  - `confirmReservationResponse = reservationResponse.extend({ rejectedCount: z.number() })`
  - `reservationHistoryResponse { items: [{ id, fromStatus: ReservationStatus|null, toStatus, actor: { id, name } | null, actorKind: 'USER'|'SYSTEM', reason: string|null, occurredAt }] }`
  - Todas as mensagens de erro em pt-BR. O documento usa a mensagem exata: `"Informe o CPF completo (11 dígitos) ou o número do passaporte."`

- [ ] **Passo 1: Escrever os testes que falham.**
  - `passengerInput aceita CPF válido pontuado e sem pontuação`: `'529.982.247-25'` e `'52998224725'` passam.
  - `passengerInput recusa CPF com dígito verificador errado`: `'529.982.247-26'` falha, com a mensagem exata do documento.
  - `passengerInput aceita passaporte FX123456`.
  - `createReservationBody recusa partySize 0 e 51`.
  - `paginationQuery aplica defaults page=1 pageSize=10 e recusa pageSize=51`.
  - `createSlotBody recusa fim antes do início com o campo endsAt`: o issue tem `path` `['endsAt']`.
- [ ] **Passo 2: Rodar e ver falhar.** `pnpm --filter @apex/contracts test`. Esperado: FAIL, módulos inexistentes.
- [ ] **Passo 3: Implementar os schemas acima.** O CPF é validado pelo algoritmo dos dois dígitos verificadores, e sequências repetidas (`11111111111`) são recusadas.
- [ ] **Passo 4: Rodar e ver passar.** `pnpm --filter @apex/contracts test && pnpm --filter @apex/contracts build`. Esperado: PASS, e `dist/` gerado.
- [ ] **Passo 5: Commit.** `feat(contracts): shared zod 4 schemas, enums and error catalog`

---

### Task 3 (Tarefa 3): Esqueleto da API, env validado, logging e Vitest

**Arquivos:**
- Criar:
  - `apps/api/package.json` (dependências: `@apex/contracts` como `workspace:*`, Nest 11 e o resto da stack);
  - `apps/api/tsconfig.json`, `tsconfig.build.json`, `nest-cli.json`;
  - `src/main.ts`, `src/app.module.ts`;
  - `src/infra/env/{env.schema.ts,env.module.ts,env.service.ts}`;
  - `src/infra/logging/logging.module.ts`;
  - `vitest.config.ts` (unplugin-swc, `include: ['src/**/*.spec.ts']`);
  - `vitest.config.e2e.ts` (`include: ['test/integration/**/*.e2e-spec.ts']`, `fileParallelism: false`, `setupFiles: ['test/setup-e2e.ts']`);
  - `.env.example` (versionado; cada chave com um comentário de uma linha dizendo o que é e como obter), `.env.test` (versionado; só valores locais de teste, nada secreto de verdade).
  - `src/infra/env/format-env-error.ts`.
  - `scripts/setup-env.mjs` (na raiz do repo).
- Modificar: `package.json` da raiz (script `setup`), `.gitignore` (`.env`, `.env.local`, `!.env.example`, `!.env.test`).
- Teste: `src/infra/env/env.schema.spec.ts`

**Interfaces:**
- Produz:
  - **Política de env (decisão do usuário):** variável que tem um valor seguro para rodar local ganha **default**; variável sem default seguro **derruba o boot com uma mensagem que diz qual é, por que falhou e como resolver**. Nenhuma env real fica no repo: só `.env.example` e `.env.test`.
  - `envSchema` (Zod). Toda chave tem `.describe('<o que é> | <como obter>')`, usado na mensagem de erro:
    - `NODE_ENV` (`development|test|production`, default `development`)
    - `PORT` (default 3333)
    - `DATABASE_URL` (url; default `postgresql://apex:apex@localhost:5433/apex` **só fora de produção**, igual ao docker-compose; obrigatória em produção)
    - `JWT_SECRET` (min 32; **sem default**; dica: `openssl rand -base64 48`)
    - `ACCESS_TOKEN_TTL_SECONDS` (default 900)
    - `REFRESH_TOKEN_TTL_DAYS` (default 7)
    - `REFRESH_REUSE_GRACE_SECONDS` (default 10)
    - `WEB_URL` (url, default `http://localhost:3000`)
    - `CORS_ORIGIN` (url, default igual a `WEB_URL`)
    - `MAIL_PROVIDER` (`console|brevo`, default `console`)
    - `BREVO_API_KEY` (opcional; obrigatório se `MAIL_PROVIDER=brevo`, via `superRefine`)
    - `MAIL_FROM` (email, default `nao-responda@apex.dev`)
    - `REVALIDATE_SECRET` (min 16; **sem default**; dica: `openssl rand -hex 16`)
    - `LOG_LEVEL` (default `info`)
  - **Guarda de produção** (`superRefine`): com `NODE_ENV=production`, recusar `JWT_SECRET` e `REVALIDATE_SECRET` iguais aos valores de `.env.example`, e `DATABASE_URL` apontando para `localhost`.
  - `formatEnvError(error: z.ZodError, schema): string`. Formato exato:
    ```
    ✖ Configuração inválida da API (apps/api/.env)

      • JWT_SECRET: obrigatória e não foi definida.
        O que é: segredo para assinar os access tokens (mín. 32 caracteres).
        Como resolver: gere com `openssl rand -base64 48` ou rode `pnpm setup`.

    Veja apps/api/.env.example e a seção "Rodando localmente" do README.
    ```
  - `loadEnv(raw: NodeJS.ProcessEnv): Env`. Em falha, escreve `formatEnvError` no stderr e chama `process.exit(1)`, **antes** do Nest subir (sem stack trace gigante).
  - `EnvService.get<K extends keyof Env>(key: K): Env[K]`
  - `scripts/setup-env.mjs`, via `pnpm setup`: para cada `apps/*/.env.example`, copia para `.env` se não existir e substitui os placeholders `__GENERATE__` por segredos aleatórios (`crypto.randomBytes`). Nunca sobrescreve um `.env` existente. Imprime o que fez.
  - `main.ts`: `helmet()`, CORS para `CORS_ORIGIN` com credentials, `app.useLogger` do pino, porta `PORT`.

- [ ] **Passo 1: Escrever o teste que falha.**
  - `envSchema exige BREVO_API_KEY quando MAIL_PROVIDER=brevo`;
  - `envSchema aplica defaults`: `PORT === 3333`, `ACCESS_TOKEN_TTL_SECONDS === 900`, `CORS_ORIGIN === WEB_URL`, `DATABASE_URL` local fora de produção;
  - `envSchema exige DATABASE_URL em produção`;
  - `envSchema recusa segredo de exemplo em produção`;
  - `formatEnvError nomeia a chave, o motivo e a dica`: sem `JWT_SECRET`, a saída contém `JWT_SECRET`, `obrigatória` e `openssl rand -base64 48`.
- [ ] **Passo 2: Rodar e ver falhar.** `pnpm --filter api test -- env.schema`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.**
  - O schema e o `EnvModule` global, com `ConfigModule.forRoot({ validate: loadEnv })`. Se o env for inválido, o boot falha com a mensagem formatada, listando **todas** as chaves com problema de uma vez.
  - O `LoggingModule` usa `nestjs-pino` com `genReqId` lendo `x-request-id` (ou gerando um UUID) e devolve o header na resposta.
- [ ] **Passo 4: Verificar.**
  - `pnpm --filter api test -- env.schema`: PASS.
  - `pnpm --filter api build`: compila.
  - `env -u JWT_SECRET node apps/api/dist/main.js` (sem `.env`): sai com código 1 e a mensagem formatada, sem stack trace.
  - `pnpm setup` duas vezes: a primeira cria `apps/api/.env`; a segunda diz que já existe e não toca nele.
- [ ] **Passo 5: Commit.** `feat(api): nest 11 skeleton with zod-validated env and pino logging`

---

### Task 4 (Tarefa 4): Núcleo de domínio (`core/`)

**Arquivos:**
- Criar:
  - `apps/api/src/core/either.ts`
  - `entities/unique-entity-id.ts`, `entities/entity.ts`, `entities/aggregate-root.ts`
  - `errors/{domain-error.ts,validation-domain-error.ts,forbidden-action.error.ts}`
  - `events/domain-event.ts`, `events/domain-events.ts`
  - `types/actor.ts`
  - `ports/date-provider.ts`, `ports/transaction-manager.ts`
  - `test/fakes/fake-date-provider.ts`, `test/in-memory/in-memory-transaction-manager.ts`
- Testes:
  - `src/core/either.spec.ts`
  - `src/core/events/domain-events.spec.ts`
  - `test/unit/architecture.spec.ts`

**Interfaces:**
- Produz:
  - `class Left<L,R> { readonly value: L; isLeft(): this is Left<L,R>; isRight(): this is Right<L,R> }`, `class Right<L,R>` simétrica, `type Either<L,R> = Left<L,R> | Right<L,R>`, `left<L,R>(v: L): Either<L,R>`, `right<L,R>(v: R): Either<L,R>`.
  - `class UniqueEntityId { constructor(value?: string) /* uuid v4 if empty */; toString(): string; equals(o): boolean }`
  - `abstract class Entity<P> { protected props: P; readonly id: UniqueEntityId; protected constructor(props: P, id?: UniqueEntityId) }`
  - `abstract class AggregateRoot<P> extends Entity<P> { get domainEvents(): DomainEvent[]; protected addDomainEvent(e: DomainEvent): void; clearEvents(): void }`
  - `abstract class DomainError extends Error { abstract readonly code: ErrorCode; readonly fields?: { field: string; message: string }[] }`
  - `class ValidationDomainError extends DomainError` (`code: 'VALIDATION_ERROR'`; construtor `(message: string, fields: { field: string; message: string }[])`). Os VOs retornam esse erro.
  - `class ForbiddenActionError extends DomainError` (`code: 'FORBIDDEN_ACTION'`, mensagem `"Você não tem permissão para esta ação."`). É compartilhado por todos os módulos.
  - `interface DomainEvent { readonly name: string; readonly occurredAt: Date; aggregateId(): UniqueEntityId }`
  - `type EventPhase = 'pre-commit' | 'post-commit'`, `interface DomainEventHandler<E extends DomainEvent = DomainEvent> { handle(event: E): Promise<void> }`
  - `class DomainEvents { register(eventName: string, handler: DomainEventHandler, phase: EventPhase): void; dispatch(aggregate: AggregateRoot<unknown>, phase: EventPhase): Promise<void> }`. O `dispatch` roda os handlers da fase na ordem de registro. No `post-commit`, um erro de handler é logado e engolido (não propaga) e, ao final, `clearEvents()`. No `pre-commit`, o erro propaga (aborta a transação). É uma classe comum; o Nest a provê como singleton.
  - `type Actor = { userId: string; role: Role }`
  - `abstract class DateProvider { abstract now(): Date }`
  - `abstract class TransactionManager { abstract run<T>(work: () => Promise<T>): Promise<T> }`
  - Fakes: `FakeDateProvider { set(d: Date); advance(ms: number) }`, `InMemoryTransactionManager` (só executa `work`).

- [ ] **Passo 1: Escrever os testes que falham.**
  - `left/right expõem isLeft/isRight e value`.
  - `DomainEvents roda handlers pre-commit antes e propaga erro`.
  - `DomainEvents engole erro de handler post-commit e limpa eventos do agregado`.
  - `domínio e aplicação não importam Nest nem Prisma`: faz glob em `src/core/**/*.ts` e `src/modules/*/domain/**/*.ts` e verifica que nenhum arquivo bate com `/from ['"](@nestjs|@prisma|prisma)/`.
- [ ] **Passo 2: Rodar e ver falhar.** `pnpm --filter api test -- core architecture`. Esperado: FAIL.
- [ ] **Passo 3: Implementar as interfaces acima.**
- [ ] **Passo 4: Rodar e ver passar.** Mesmo comando. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(api): domain core (Either, entities, aggregate root, two-phase domain events)`

---

### Task 5 (Tarefa 5): Domínio de slots (Resource, Slot, TimeWindow, CreateSlot, RemoveSlot)

**Arquivos:**
- Criar em `apps/api/src/modules/slots/domain/slot/`:
  - `enterprise/entities/{resource.ts,slot.ts}`
  - `enterprise/entities/value-objects/time-window.ts`
  - `enterprise/events/{slot-created.event.ts,slot-removed.event.ts}`
  - `application/repositories/{resources.repository.ts,slots.repository.ts,slot-reservations-counter.ts}`
  - `application/use-cases/{create-slot.use-case.ts,remove-slot.use-case.ts}`
  - `application/use-cases/errors/{slot-overlap.error.ts,slot-has-reservations.error.ts,slot-not-found.error.ts,resource-not-found.error.ts,invalid-time-window.error.ts}`
  - `ForbiddenActionError` e `ValidationDomainError` vêm de `src/core/errors/` (Tarefa 4).
- Criar em `apps/api/test/`:
  - `in-memory/{in-memory-resources.repository.ts,in-memory-slots.repository.ts,in-memory-slot-reservations-counter.ts}`
  - `factories/{make-resource.ts,make-slot.ts}`
- Testes: `time-window.spec.ts`, `create-slot.use-case.spec.ts`, `remove-slot.use-case.spec.ts`

**Interfaces:**
- Consome: Tarefa 4 (`AggregateRoot`, `Either`, `DomainError`, `Actor`, `DateProvider`).
- Produz:
  - `class TimeWindow { static create(startsAt: Date, endsAt: Date): Either<InvalidTimeWindowError, TimeWindow>; startsAt; endsAt; overlaps(o: TimeWindow): boolean /* half-open [start,end) */; durationMs }`
  - `class Resource extends Entity<{ slug; name; type: ResourceType; capacity: number|null; capacityLabel: string|null; location; description; amenities: string[]; coverImage; gallery: string[] }>`, com getters e `static restore(props, id)`.
  - `class Slot extends AggregateRoot<{ resourceId: UniqueEntityId; window: TimeWindow; createdBy: string; deletedAt: Date|null; createdAt: Date }>`:
    - `static create({ resourceId, window, createdBy }, now): Slot` registra `SlotCreated`;
    - `remove(now): void` define `deletedAt` e registra `SlotRemoved`;
    - `get isRemoved`;
    - `hasStarted(now): boolean`.
  - `abstract class ResourcesRepository { findById(id: string): Promise<Resource|null>; findBySlug(slug: string): Promise<Resource|null>; list(filter?: { type?: ResourceType }): Promise<Resource[]> }`
  - `abstract class SlotsRepository { findById(id: string): Promise<Slot|null>; findOverlapping(resourceId: string, window: TimeWindow): Promise<Slot|null> /* ignora removidos */; create(slot: Slot): Promise<void>; save(slot: Slot): Promise<void> }`. O `create` lança `SlotOverlapError` quando o banco recusa (R10, defesa em profundidade).
  - `abstract class SlotReservationsCounter { countNonCancelled(slotId: string): Promise<number> }`
  - `class CreateSlotUseCase { execute({ actor, resourceId, startsAt, endsAt }): Promise<Either<ForbiddenActionError|ResourceNotFoundError|InvalidTimeWindowError|SlotOverlapError, { slot: Slot }>> }`. Só ADMIN. Mensagem do overlap: `` `O ${resource.name} já tem um slot das ${HH:mm} às ${HH:mm} que sobrepõe este horário.` ``, com os horários em America/Sao_Paulo.
  - `class RemoveSlotUseCase { execute({ actor, slotId }): Promise<Either<ForbiddenActionError|SlotNotFoundError|SlotHasReservationsError, void>> }`. Só ADMIN. A mensagem é `"Este slot tem reservas ativas e não pode ser removido."`. O slot é removido logicamente e salvo dentro de `TransactionManager.run`, com o dispatch pós-commit.
  - `InvalidTimeWindowError extends ValidationDomainError`, com `code: VALIDATION_ERROR` e `fields: [{ field: 'endsAt', message: 'O fim precisa ser depois do início.' }]`.

- [ ] **Passo 1: Escrever os testes que falham.**
  - `TimeWindow considera [14:00,16:00) e [16:00,17:00) sem sobreposição`.
  - `TimeWindow detecta sobreposição parcial`.
  - `CreateSlot: AGENT recebe ForbiddenActionError`.
  - `CreateSlot: recusa sobreposição no mesmo recurso com mensagem nomeando o recurso e horários`. Exemplo: Hangar 3 com 14:00–16:00 existente e pedido 15:00–17:00; a mensagem é igual a `'O Hangar 3 já tem um slot das 14:00 às 16:00 que sobrepõe este horário.'`.
  - `CreateSlot: permite mesmo horário em recurso diferente`.
  - `CreateSlot: registra SlotCreated`.
  - `RemoveSlot: recusa quando há reserva não cancelada`.
  - `RemoveSlot: remove logicamente slot sem reservas e some de findOverlapping`.
- [ ] **Passo 2: Rodar e ver falhar.** `pnpm --filter api test -- slots`. Esperado: FAIL.
- [ ] **Passo 3: Implementar entidades, VO, portas, use cases e as versões em memória.**
- [ ] **Passo 4: Rodar e ver passar.** Mesmo comando. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(api): slots domain with overlap and removal rules`

---

### Task 6 (Tarefa 6): Entidade Reservation (máquina de estados, VOs, eventos)

**Arquivos:**
- Criar em `apps/api/src/modules/reservations/domain/reservation/enterprise/`:
  - `entities/{reservation.ts,passenger.ts}`
  - `entities/value-objects/{reservation-code.ts,party-size.ts,document.ts,email.ts}`
  - `events/{reservation-created,reservation-confirmed,reservation-checked-in,reservation-completed,reservation-cancelled}.event.ts`
- Criar os erros em `application/use-cases/errors/`: `invalid-status-transition`, `reservation-immutable`, `cancellation-window-closed`, `check-in-window`, `reservation-not-started`, `slot-already-started` (`.error.ts` cada).
- Criar `apps/api/test/factories/make-reservation.ts`.
- Testes: `reservation.spec.ts`, `document.spec.ts`, `reservation-code.spec.ts`

**Interfaces:**
- Consome: Tarefa 4, e `TimeWindow` da Tarefa 5.
- Produz:
  - `class Document { static create(raw: string): Either<ValidationDomainError, Document>; value; kind: 'CPF'|'PASSPORT'; masked(): string }`. CPF `52998224725` vira `***.982.247-**`; passaporte `FX123456` vira `*****456`.
  - `class ReservationCode { static create(raw): Either<…>; value }`. Formato `APX-[A-HJ-NP-Z2-9]{4}`.
  - `class PartySize { static create(n): Either<…>; value }`, para 1 a 50.
  - `class Passenger extends Entity<{ fullName; document: Document; email: Email; aircraftRegistration: string|null }>`
  - `type ReservationStatus` (o enum de contracts).
  - `class Reservation extends AggregateRoot<{ code; slotId; passenger; partySize: PartySize|null; status; notes; createdBy; confirmedBy; checkedInBy; completedBy; cancelledBy; cancellationReason; createdAt; updatedAt; confirmedAt; checkedInAt; completedAt; cancelledAt }>`:
    - `static create(input: { code: ReservationCode; slotId: string; passenger: Passenger; partySize: PartySize|null; notes: string|null; createdBy: string }, now: Date): Reservation` → PENDING, com `ReservationCreated`;
    - `static restore(props, id): Reservation`;
    - `confirm(actor: Actor, now: Date, slotStartsAt: Date): Either<ReservationImmutableError|InvalidStatusTransitionError|SlotAlreadyStartedError, void>`: só PENDING e `now < slotStartsAt`;
    - `checkIn(actor: Actor, now: Date, slot: { startsAt: Date; endsAt: Date }): Either<…|CheckInWindowError, void>`: só CONFIRMED, com `startsAt − 2h ≤ now < endsAt`;
    - `complete(actor: Actor, now: Date, slotStartsAt: Date): Either<…|ReservationNotStartedError, void>`: só CHECKED_IN e `now ≥ startsAt`;
    - `cancel(actor: Actor, now: Date, slotStartsAt: Date, reason: string|null): Either<…|CancellationWindowClosedError, void>`: PENDING ou CONFIRMED, com `now ≤ startsAt − 4h`;
    - `cancelDueToConflict(winnerCode: string, now: Date): Either<…, void>`: só PENDING, motivo `` `Conflito: slot confirmado para ${winnerCode}` ``, `cancelledBy = null`, evento com `cause: 'SLOT_CONFLICT'`;
    - `isExpired(now: Date, slotStartsAt: Date): boolean`, que é `status === 'PENDING' && now >= slotStartsAt`.
  - Todo evento `Reservation*Event` estende `ReservationStatusChangedEvent { reservationId; code; slotId; fromStatus: ReservationStatus|null; toStatus; actorId: string|null; actorKind: 'USER'|'SYSTEM'; reason: string|null; cause?: 'SLOT_CONFLICT'; occurredAt }`. O `name` de cada um: `reservation.created`, `reservation.confirmed`, `reservation.checked_in`, `reservation.completed`, `reservation.cancelled`.
  - Toda mutação em COMPLETED ou CANCELLED retorna `ReservationImmutableError` (checado antes da transição).

- [ ] **Passo 1: Escrever os testes que falham** (`describe('Reservation')`).
  - `nasce PENDING e registra ReservationCreated`.
  - `confirma PENDING e registra ReservationConfirmed com actorId`.
  - `não faz check-in de PENDING (InvalidStatusTransitionError)`.
  - `não confirma depois que o slot começou (SlotAlreadyStartedError)`.
  - `permite check-in 2h antes do início e recusa 2h01 antes`.
  - `não conclui antes do início do slot (ReservationNotStartedError)`.
  - `permite cancelar exatamente 4h antes do início`: `now = startsAt − 4h`, resultado `isRight()`.
  - `recusa cancelar 1ms depois do limite de 4h (CancellationWindowClosedError)`.
  - `não permite cancelar CHECKED_IN`.
  - `reservas COMPLETED e CANCELLED são imutáveis`: confirm, checkIn, complete e cancel retornam `ReservationImmutableError`.
  - `cancelDueToConflict ignora a janela de 4h e grava o motivo com o código vencedor`.
  - `isExpired é true para PENDING com slot já iniciado`.
  - Em `Document`: aceita e mascara CPF e passaporte com os valores exatos acima.
- [ ] **Passo 2: Rodar e ver falhar.** `pnpm --filter api test -- reservation.spec document reservation-code`. Esperado: FAIL.
- [ ] **Passo 3: Implementar a entidade, os VOs e os eventos** conforme as interfaces.
- [ ] **Passo 4: Rodar e ver passar.** Mesmo comando. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(api): rich Reservation aggregate with lifecycle rules and domain events`

---

### Task 7 (Tarefa 7): Use cases de reservas (criar, confirmar com R1/R12, check-in, concluir, cancelar)

**Arquivos:**
- Criar em `apps/api/src/modules/reservations/domain/reservation/application/`:
  - `repositories/reservations.repository.ts`
  - `services/code-generator.ts` (porta)
  - `use-cases/{create-reservation,confirm-reservation,check-in-reservation,complete-reservation,cancel-reservation}.use-case.ts`
  - `use-cases/errors/{reservation-not-found,slot-not-available,slot-already-booked,party-size-exceeds-capacity,party-size-required}.error.ts`
  - `use-cases/assert-staff.ts`
- Criar em `apps/api/test/`: `in-memory/in-memory-reservations.repository.ts` (recebe `DomainEvents` e chama `dispatch(r, 'pre-commit')` em `create` e `save`), `fakes/fake-code-generator.ts`
- Testes: um `*.use-case.spec.ts` por use case.

**Interfaces:**
- Consome: Tarefas 4 a 6 (`SlotsRepository`, `ResourcesRepository`, `TransactionManager`, `DomainEvents`, `DateProvider`).
- Produz:
  - `abstract class ReservationsRepository`:
    - `findById(id: string): Promise<Reservation|null>`
    - `findPendingBySlot(slotId: string): Promise<Reservation[]>`
    - `hasOccupying(slotId: string, excludeId?: string): Promise<boolean>`, onde ocupar significa CONFIRMED, CHECKED_IN ou COMPLETED
    - `create(r: Reservation): Promise<void>`
    - `save(r: Reservation): Promise<void>`. **Lança `SlotAlreadyBookedError`** quando o índice da R1 recusa.
  - `abstract class CodeGenerator { generate(): string }`
  - `assertStaff(actor: Actor): Either<ForbiddenActionError, void>`: AGENT ou ADMIN.
  - `CreateReservationUseCase.execute({ actor, slotId, partySize?: number, passenger: { fullName, document, email, aircraftRegistration? }, notes? }): Promise<Either<ForbiddenActionError|SlotNotFoundError|SlotNotAvailableError|SlotAlreadyStartedError|PartySizeRequiredError|PartySizeExceedsCapacityError|ValidationDomainError, { reservation: Reservation }>>`
    - Valida os VOs.
    - Slot removido ou ocupado: `SlotNotAvailableError`.
    - Slot já começado: `SlotAlreadyStartedError`.
    - Recurso com capacidade e sem `partySize`: `PartySizeRequiredError`.
    - `partySize > capacity`: `PartySizeExceedsCapacityError`, com a mensagem `` `${resource.name} recebe até ${capacity} pessoas.` ``.
    - Recurso sem capacidade: `partySize` é gravado como `null`.
    - Código único com até 3 tentativas.
  - `ConfirmReservationUseCase.execute({ actor, reservationId }): Promise<Either<…|SlotAlreadyBookedError, { reservation: Reservation; rejectedCount: number }>>`
    - Dentro de `transactionManager.run`: confirmar; `hasOccupying(slotId, id)` dá `SlotAlreadyBookedError`; `save`; para cada pendente do mesmo slot, `cancelDueToConflict(code)` e `save`. O dispatch **pré-commit** é responsabilidade do repositório dentro de `save`/`create`, tanto no Prisma (Tarefa 11) quanto no em memória, e o use case não o chama.
    - Depois do commit, dispatch pós-commit.
    - Se o `save` lançar `SlotAlreadyBookedError` (corrida), retornar `left`.
  - `CheckInReservationUseCase`, `CompleteReservationUseCase` e `CancelReservationUseCase` (este com `reason: string|null`) seguem o mesmo padrão: `execute({ actor, reservationId, ... })` dá `Either<…, { reservation }>`, com o mesmo fluxo de transação e dispatch em duas fases.

- [ ] **Passo 1: Escrever os testes que falham.**
  - `CreateReservation: VIEWER recebe ForbiddenActionError`.
  - `CreateReservation: recusa partySize acima da capacidade com mensagem "Sala VIP Aurora recebe até 12 pessoas."`.
  - `CreateReservation: exige partySize em recurso com capacidade`.
  - `CreateReservation: grava partySize null para hangar`.
  - `CreateReservation: recusa slot removido ou já confirmado (SlotNotAvailableError)`.
  - `CreateReservation: permite dois pedidos PENDING no mesmo slot`.
  - `ConfirmReservation: VIEWER recebe ForbiddenActionError`.
  - `ConfirmReservation: recusa quando outra reserva já ocupa o slot (SlotAlreadyBookedError)`.
  - `ConfirmReservation: cancela os outros PENDING do slot por conflito e retorna rejectedCount=2`.
  - `ConfirmReservation: despacha ReservationConfirmed pós-commit`, com um handler espião registrado.
  - `ConfirmReservation: retorna SlotAlreadyBookedError quando o repositório acusa corrida`: um repositório falso cujo `save` lança.
  - `CancelReservation: recusa a menos de 4h (CancellationWindowClosedError)`.
  - `CancelReservation: grava motivo opcional`.
  - `CheckIn` e `Complete`: retornam `ReservationNotFoundError` para id inexistente.
- [ ] **Passo 2: Rodar e ver falhar.** `pnpm --filter api test -- use-case`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.**
- [ ] **Passo 4: Rodar e ver passar.** Mesmo comando. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(api): reservation use cases with slot conflict handling (R1, R12)`

---

### Task 8 (Tarefa 8): Consultas de leitura (listar e ver reservas, histórico, recursos, slots livres, board)

**Arquivos:**
- Criar:
  - **Reservas:** `use-cases/{list-reservations,get-reservation-by-id,get-reservation-history}.use-case.ts` e `repositories/reservation-history.repository.ts` (`reservations`); `application/repositories/reservation-details.reader.ts` (read model com slot, recurso e nomes dos usuários).
  - **Slots:** `use-cases/{list-resources,get-resource,list-available-slots,get-slot-board}.use-case.ts` e `repositories/{slot-availability.reader.ts,slot-board.reader.ts}`.
  - **In-memory** correspondentes em `apps/api/test/in-memory/`.
- Testes: um spec por use case.

**Interfaces:**
- Produz:
  - `type ReservationDetails = { reservation: Reservation; slot: Slot; resource: Resource; createdBy: { id; name } }`
  - `abstract class ReservationDetailsReader { findById(id): Promise<ReservationDetails|null>; list(q: { status?; date?: string; slotId?; page: number; pageSize: number }): Promise<{ items: ReservationDetails[]; total: number }> }`. O `date` é interpretado em America/Sao_Paulo sobre `slot.startsAt`; a ordenação é por `slot.startsAt` asc e depois `createdAt`.
  - `type HistoryEntry = { id; fromStatus: ReservationStatus|null; toStatus; actor: { id; name }|null; actorKind: 'USER'|'SYSTEM'; reason: string|null; occurredAt: Date }`
  - `abstract class ReservationHistoryRepository { append(e: Omit<HistoryEntry,'id'|'actor'> & { reservationId: string; actorId: string|null }): Promise<void>; listByReservation(id): Promise<HistoryEntry[]> }`, em ordem cronológica.
  - `ListReservationsUseCase.execute(q)` devolve `Either<never, { items: ReservationDetails[]; total; page; pageSize }>`.
  - `GetReservationByIdUseCase` e `GetReservationHistoryUseCase` (404 via `ReservationNotFoundError`).
  - `abstract class SlotAvailabilityReader { listFree(q: { date: string; resourceType?; resourceId?; partySize?; now: Date }): Promise<{ slot: Slot; resource: Resource }[]> }`. Livre significa: não removido, sem ocupante (CONFIRMED, CHECKED_IN, COMPLETED) e com `startsAt > now`. O filtro `partySize` exclui recursos com capacidade menor.
  - `abstract class SlotBoardReader { board(date: string): Promise<{ resource: Resource; slots: { slot: Slot; status: SlotBoardStatus; pendingCount: number; reservationId: string|null }[] }[]> }`. O status é o do ocupante, se houver; senão `PENDING` se `pendingCount > 0`; senão `CANCELLED` se só há canceladas; senão `FREE`.
  - `ListResources`, `GetResource`, `ListAvailableSlots` e `GetSlotBoard` (este só ADMIN; os demais públicos).

- [ ] **Passo 1: Escrever os testes que falham.**
  - `ListAvailableSlots exclui slot com reserva confirmada e mantém slot só com pendentes`.
  - `ListAvailableSlots exclui recursos com capacidade menor que partySize`.
  - `ListAvailableSlots exclui slots já iniciados`.
  - `GetSlotBoard marca PENDING com pendingCount=3 e CONFIRMED com reservationId`.
  - `GetSlotBoard: AGENT recebe ForbiddenActionError`.
  - `GetReservationHistory retorna ordem cronológica`.
  - `GetReservationById retorna ReservationNotFoundError`.
- [ ] **Passo 2: Rodar e ver falhar.** `pnpm --filter api test -- list- get-`. Esperado: FAIL.
- [ ] **Passo 3: Implementar os use cases e os readers em memória.**
- [ ] **Passo 4: Rodar e ver passar.** Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(api): read-side use cases for reservations, history, availability and slot board`

---

### Task 9 (Tarefa 9): Identidade (login, refresh com rotação e tolerância, logout, me)

**Arquivos:**
- Criar em `apps/api/src/modules/identity/domain/user/`:
  - `enterprise/entities/{user.ts,refresh-token.ts}`
  - `application/repositories/{users.repository.ts,refresh-tokens.repository.ts}`
  - `application/cryptography/{hasher.ts,hash-comparer.ts,encrypter.ts,token-generator.ts,token-hasher.ts}`
  - `application/use-cases/{authenticate-user,refresh-session,revoke-session,get-current-user}.use-case.ts`
  - `application/use-cases/errors/{invalid-credentials,invalid-refresh-token,refresh-token-rotated}.error.ts`
- Criar em `apps/api/test/`: `fakes/{fake-hasher,fake-encrypter,fake-token-generator}.ts`, `in-memory/{in-memory-users,in-memory-refresh-tokens}.repository.ts`
- Testes: um spec por use case.

**Interfaces:**
- Produz:
  - `User extends Entity<{ name; email; passwordHash: string|null; role: Role; googleId: string|null; createdAt }>`
  - `RefreshToken extends Entity<{ userId; tokenHash; familyId; expiresAt; revokedAt: Date|null; rotatedAt: Date|null; replacedById: string|null; createdAt }>`
  - `abstract class Encrypter { sign(payload: { sub: string; role: Role; name: string }, expiresInSeconds: number): Promise<string> }`
  - `abstract class TokenGenerator { random(): string /* 48 bytes base64url */ }`
  - `abstract class TokenHasher { hash(raw: string): string /* sha256 hex */ }`
  - `type SessionTokens = { accessToken: string; refreshToken: string; user: { id; name; email; role } }`
  - `AuthenticateUserUseCase.execute({ email, password })` devolve `Either<InvalidCredentialsError, SessionTokens>`. Cria uma nova família de refresh token. A mensagem de erro é `"E-mail ou senha incorretos."`, a mesma para e-mail inexistente e para senha errada.
  - `RefreshSessionUseCase.execute({ refreshToken })` devolve `Either<InvalidRefreshTokenError|RefreshTokenRotatedError, SessionTokens>`.
    - Token desconhecido, expirado ou revogado: `InvalidRefreshTokenError`.
    - Token já rotacionado com `now − rotatedAt ≤ graceSeconds`: `RefreshTokenRotatedError`, sem revogar nada.
    - Token já rotacionado fora da tolerância: revoga **todos** os tokens da família e devolve `InvalidRefreshTokenError`.
    - Caminho normal: marca o atual com `rotatedAt` e `replacedById` e emite um novo token na mesma família.
    - `graceSeconds` vem do construtor (env `REFRESH_REUSE_GRACE_SECONDS`).
  - `RevokeSessionUseCase.execute({ refreshToken })`: revoga a família; é idempotente.
  - `GetCurrentUserUseCase.execute({ userId })`.

- [ ] **Passo 1: Escrever os testes que falham.**
  - `autentica com senha correta e emite access e refresh`.
  - `recusa senha errada e e-mail inexistente com a mesma mensagem`.
  - `refresh rotaciona e o token antigo não serve mais após a tolerância`.
  - `reuso dentro de 10s retorna REFRESH_TOKEN_ROTATED sem revogar a família`: o token novo continua válido.
  - `reuso após 10s revoga toda a família`: o token novo também passa a falhar.
  - `refresh expirado é inválido`.
  - `logout revoga a família e é idempotente`.
- [ ] **Passo 2: Rodar e ver falhar.** `pnpm --filter api test -- identity`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.**
- [ ] **Passo 4: Rodar e ver passar.** Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(api): identity use cases with refresh rotation, grace window and reuse detection`

---

### Task 10 (Tarefa 10): Schema Prisma, migrations com constraints e unidade de trabalho

**Arquivos:**
- Criar:
  - `apps/api/prisma/schema.prisma` (modelos da spec, seção 7)
  - `prisma/migrations/0001_init/migration.sql` (gerado)
  - `prisma/migrations/0002_domain_constraints/migration.sql` (escrito à mão)
  - `src/infra/database/{prisma.service.ts,prisma-transaction-manager.ts,database.module.ts}`
  - `test/setup-e2e.ts`, `test/integration/helpers/{create-test-app.ts,reset-database.ts}`
  - `src/modules/health/health.controller.ts`
- Teste: `test/integration/database-constraints.e2e-spec.ts`

**Interfaces:**
- Produz:
  - O `PrismaService`, que estende `PrismaClient`, e o `PrismaTransactionManager implements TransactionManager`. Ele usa `AsyncLocalStorage<Prisma.TransactionClient>`: `run(work)` abre `$transaction(async tx => als.run(tx, work))` com isolamento `ReadCommitted`. `PrismaService.client` devolve o `tx` do ALS, se houver, ou o próprio cliente. **Todos os repositórios Prisma usam `this.prisma.client`.**
  - `resetDatabase()`: `TRUNCATE` de todas as tabelas de domínio com `RESTART IDENTITY CASCADE`.
  - `createTestApp(): Promise<INestApplication>`, que monta o `AppModule` com o env de teste e os pipes, filtros e guards globais. Fica pronto para receber os controllers das tarefas seguintes.
  - `GET /health` (público) devolve `{ status: 'ok', db: 'ok' }` via `SELECT 1`. Se o banco cair, 503.
- A migration 0002 contém exatamente:
  - `CREATE EXTENSION IF NOT EXISTS btree_gist;`
  - `ALTER TABLE "Slot" ADD CONSTRAINT slot_window_valid CHECK ("endsAt" > "startsAt");`
  - `ALTER TABLE "Slot" ADD CONSTRAINT slot_no_overlap EXCLUDE USING gist ("resourceId" WITH =, tstzrange("startsAt","endsAt",'[)') WITH &&) WHERE ("deletedAt" IS NULL);`
  - `CREATE UNIQUE INDEX reservation_one_occupant_per_slot ON "Reservation" ("slotId") WHERE status IN ('CONFIRMED','CHECKED_IN','COMPLETED');`
  - Os nomes de tabela e coluna seguem o schema gerado; ajustar as aspas conforme `@@map`, se usado.
- O `test/setup-e2e.ts` carrega `.env.test` (`DATABASE_URL=postgresql://apex:apex@localhost:5433/apex_test`) e roda `prisma migrate deploy` uma vez (`globalSetup`).

- [ ] **Passo 1: Escrever o teste de integração que falha.**
  - `banco recusa dois slots sobrepostos do mesmo recurso`: INSERT direto via Prisma, esperando o erro de exclusion constraint.
  - `banco aceita slot sobreposto se o anterior foi removido logicamente`.
  - `banco recusa segunda reserva CONFIRMED no mesmo slot` (P2002).
  - `banco aceita várias PENDING no mesmo slot`.
  - `GET /health responde 200 { status: "ok", db: "ok" }`.
- [ ] **Passo 2: Rodar e ver falhar.** `pnpm db:up && pnpm --filter api test:e2e -- database-constraints`. Esperado: FAIL.
- [ ] **Passo 3: Escrever o schema, gerar a migration 0001** (`pnpm --filter api prisma migrate dev --name init --create-only`), **escrever a 0002 e implementar** `PrismaService`, o TM, o helper de reset e o health.
- [ ] **Passo 4: Rodar e ver passar.** Mesmo comando. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(api): prisma schema with db-level guarantees for slot overlap and single occupant`

---

### Task 11 (Tarefa 11): Repositórios Prisma e mappers

**Arquivos:**
- Criar:
  - em `modules/slots/infra/database/`: `mappers/{prisma-resource.mapper.ts,prisma-slot.mapper.ts}`, `repositories/{prisma-resources,prisma-slots,prisma-slot-reservations-counter,prisma-slot-availability.reader,prisma-slot-board.reader}.ts`;
  - em `modules/reservations/infra/database/`: `mappers/prisma-reservation.mapper.ts`, `repositories/{prisma-reservations,prisma-reservation-details.reader,prisma-reservation-history}.ts`;
  - em `modules/identity/infra/database/`: `mappers/{prisma-user,prisma-refresh-token}.mapper.ts`, `repositories/{prisma-users,prisma-refresh-tokens}.ts`;
  - `src/infra/database/sao-paulo-day.ts`.
- Testes: `test/integration/repositories.e2e-spec.ts`

**Interfaces:**
- Consome: as portas das Tarefas 5, 7, 8 e 9; `PrismaService.client` da Tarefa 10.
- Produz:
  - Mappers estáticos: `PrismaXMapper.toDomain(raw): X` e `PrismaXMapper.toPrisma(x): Prisma.XUncheckedCreateInput`. O Passenger é montado a partir das colunas embutidas.
  - `saoPauloDayRange(date: string): { start: Date; end: Date }`. Calcula os limites UTC do dia em `America/Sao_Paulo` (UTC−3 fixo; o Brasil não tem horário de verão desde 2019, e isso fica comentado).
  - `PrismaReservationsRepository.save/create` traduzem o `P2002` no índice `reservation_one_occupant_per_slot` para `throw new SlotAlreadyBookedError()`. `PrismaSlotsRepository.create` traduz o erro `23P01` (exclusion violation) para `SlotOverlapError`.
  - Os repositórios despacham **pré-commit** dentro do `save`/`create`, chamando `domainEvents.dispatch(aggregate, 'pre-commit')`. Os use cases chamam o pós-commit depois de `run`.

- [ ] **Passo 1: Escrever os testes de integração que falham.**
  - `ReservationDetailsReader filtra date em America/Sao_Paulo`: slot às `2026-12-18T02:30:00Z` aparece em `date=2026-12-17`; slot às `2026-12-17T00:30:00Z` não aparece.
  - `ReservationDetailsReader pagina e retorna total`.
  - `PrismaReservationsRepository.save lança SlotAlreadyBookedError na segunda confirmação do mesmo slot`.
  - `PrismaSlotsRepository.create lança SlotOverlapError em sobreposição`.
  - `SlotBoardReader agrega PENDING com pendingCount`.
  - `mapper faz ida e volta de Reservation sem perder campos`.
- [ ] **Passo 2: Rodar e ver falhar.** `pnpm --filter api test:e2e -- repositories`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.**
- [ ] **Passo 4: Rodar e ver passar.** Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(api): prisma repositories, mappers and read models`

---

### Task 12 (Tarefa 12): Infra HTTP (pipe Zod, filtro de erros, auth guards, Swagger, rate limit)

**Arquivos:**
- Criar em `apps/api/src/infra/http/`:
  - `zod-validation.pipe.ts`, `api-zod.decorators.ts`, `domain-error.filter.ts`, `error-status.map.ts`
  - `auth/{jwt-auth.guard.ts,roles.guard.ts,public.decorator.ts,roles.decorator.ts,current-user.decorator.ts,jose-encrypter.ts,jwt-verifier.ts}`
  - `cryptography/{bcrypt-hasher.ts,crypto-token-generator.ts,sha256-token-hasher.ts}`
  - `http.module.ts`
- Teste: `test/integration/http-infra.e2e-spec.ts` (usa um controller de teste registrado só no teste)

**Interfaces:**
- Produz:
  - `new ZodValidationPipe(schema)`: converte `ZodError` em 422 `{ statusCode: 422, code: 'VALIDATION_ERROR', message: 'Dados inválidos.', fields: issues.map(i => ({ field: i.path.join('.'), message: i.message })) }`.
  - `@ApiZodBody(schema)`, `@ApiZodQuery(schema)`, `@ApiZodResponse(status, schema)`: registram `z.toJSONSchema(schema)` no Swagger. Um controller usa `@Body(new ZodValidationPipe(schema))` junto com `@ApiZodBody(schema)`.
  - `errorStatusMap: Record<ErrorCode, number>`, conforme a seção 8.2 da spec:
    - **401:** `UNAUTHENTICATED`, `TOKEN_EXPIRED`, `INVALID_CREDENTIALS`, `INVALID_REFRESH_TOKEN`, `REFRESH_TOKEN_ROTATED`;
    - **403:** `FORBIDDEN_ACTION`;
    - **404:** `*_NOT_FOUND`;
    - **409:** `SLOT_ALREADY_BOOKED`, `SLOT_NOT_AVAILABLE`, `SLOT_OVERLAP`, `SLOT_HAS_RESERVATIONS`;
    - **422:** os demais de domínio, `VALIDATION_ERROR` e `IDEMPOTENCY_KEY_REUSED`;
    - **429:** `RATE_LIMITED`;
    - **500:** `INTERNAL_ERROR`.
  - `class DomainErrorHttpException extends HttpException` (construída com um `DomainError`) e o `DomainErrorFilter` global. O filtro formata `DomainErrorHttpException`, as `HttpException` do Nest (401, 403, 404, 429 mapeados para os codes) e erros desconhecidos (500 `INTERNAL_ERROR`, com log e sem stack na resposta).
  - O helper `unwrap<T>(result: Either<DomainError, T>): T` lança `DomainErrorHttpException` se `left`. Os controllers usam esse helper.
  - O `JwtAuthGuard` é global e respeita `@Public()`.
    - Lê o `Bearer` e verifica com `jose` HS256 (`JWT_SECRET`).
    - Token expirado: lança 401 `TOKEN_EXPIRED` com a mensagem `"Sua sessão expirou."`.
    - Token ausente ou inválido: 401 `UNAUTHENTICATED`.
    - Coloca `request.user: Actor & { name: string }`.
  - O `RolesGuard` é global e usa `@Roles(...roles: Role[])`. Sem o role, 403 `FORBIDDEN_ACTION` com `"Você não tem permissão para esta ação."`.
  - `@CurrentUser()` devolve o `Actor & { name }`.
  - `ThrottlerModule` com o nome `auth`: 10 requisições por minuto, aplicado via `@Throttle` nos controllers de auth e ticket (429 `RATE_LIMITED`).
  - Swagger em `/docs` (`DocumentBuilder` com `addBearerAuth`).

- [ ] **Passo 1: Escrever os testes que falham.**
  - `body inválido retorna 422 com fields[{ field, message }] em pt-BR`.
  - `rota protegida sem token retorna 401 UNAUTHENTICATED`.
  - `token expirado retorna 401 TOKEN_EXPIRED`: assinado com `exp` no passado.
  - `role sem permissão retorna 403 FORBIDDEN_ACTION`.
  - `erro inesperado retorna 500 INTERNAL_ERROR sem stack`.
  - `GET /docs-json lista o schema do body do controller de teste`.
- [ ] **Passo 2: Rodar e ver falhar.** `pnpm --filter api test:e2e -- http-infra`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.**
- [ ] **Passo 4: Rodar e ver passar.** Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(api): http infra (zod pipe, error filter, jwt and role guards, swagger, throttling)`

---

### Task 13 (Tarefa 13): Controllers de auth, recursos e slots

**Arquivos:**
- Criar:
  - **identity/interfaces/http:** `controllers/{login,refresh-session,logout,get-me}.controller.ts`, `presenters/{session.presenter.ts,user.presenter.ts}`, `identity.module.ts`
  - **slots/interfaces/http:** `controllers/{list-resources,get-resource,list-available-slots,get-slot-board,create-slot,remove-slot}.controller.ts`, `presenters/{resource.presenter.ts,slot.presenter.ts,slot-board.presenter.ts}`, `slots.module.ts`
- Teste: `test/integration/auth-and-slots.e2e-spec.ts`

**Interfaces:**
- Consome: os use cases das Tarefas 5, 8 e 9; a infra da Tarefa 12; os schemas de `@apex/contracts`.
- Produz: as rotas da spec (seção 8.2), com respostas validadas por tipo contra os schemas de saída (`satisfies z.infer<typeof resourceResponse>` nos presenters):
  - `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`
  - `GET /resources`, `GET /resources/:id`
  - `GET /slots`, `GET /slots/board`
  - `POST /slots` (201), `DELETE /slots/:id` (204)
- Status:
  - login, refresh e logout respondem **200**;
  - as rotas públicas usam `@Public()`;
  - `board`, `POST /slots` e `DELETE /slots/:id` usam `@Roles('ADMIN')`.

- [ ] **Passo 1: Escrever os testes que falham.**
  - `login devolve tokens e user; senha errada 401 INVALID_CREDENTIALS`.
  - `refresh rotaciona; reapresentar o antigo em <10s dá 401 REFRESH_TOKEN_ROTATED`.
  - `GET /resources é público e não contém dados de reserva`: as chaves da resposta são exatamente as de `resourceResponse`.
  - `GET /slots?date=… lista só livres`.
  - `POST /slots por AGENT dá 403; por ADMIN com sobreposição dá 409 SLOT_OVERLAP`.
  - `DELETE /slots/:id com reserva ativa dá 409 SLOT_HAS_RESERVATIONS`.
  - `GET /slots/board por ADMIN traz pendingCount`.
  - `login acima de 10/min dá 429 RATE_LIMITED`.
- [ ] **Passo 2: Rodar e ver falhar.** `pnpm --filter api test:e2e -- auth-and-slots`. Esperado: FAIL.
- [ ] **Passo 3: Implementar os controllers (finos: validar, chamar o use case, apresentar) e os módulos Nest**, ligando as portas às implementações Prisma e de criptografia.
- [ ] **Passo 4: Rodar e ver passar.** Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(api): auth, resources and slots endpoints`

---

### Task 14 (Tarefa 14): Controllers de reservas, presenter com máscara e idempotência

**Arquivos:**
- Criar em `reservations/interfaces/http/`:
  - `controllers/{create-reservation,list-reservations,get-reservation,get-reservation-history,confirm-reservation,check-in-reservation,complete-reservation,cancel-reservation}.controller.ts`
  - `presenters/{reservation.presenter.ts,reservation-history.presenter.ts}`
  - `idempotency/{idempotency.store.ts (porta),prisma-idempotency.store.ts,idempotency.interceptor.ts}`
  - `reservations.module.ts`
- Teste: `test/integration/reservations.e2e-spec.ts`

**Interfaces:**
- Produz:
  - Rotas:
    - `POST /reservations` (201)
    - `GET /reservations`, que devolve `paginated(reservationResponse)`
    - `GET /reservations/:id`
    - `GET /reservations/:id/history`
    - `PATCH /reservations/:id/confirm` (devolve `confirmReservationResponse`)
    - `PATCH /reservations/:id/checkin`
    - `PATCH /reservations/:id/complete`
    - `DELETE /reservations/:id` (200 com a reserva; corpo `cancelReservationBody` opcional)
  - Roles: os GET aceitam qualquer autenticado; as mutações usam `@Roles('AGENT','ADMIN')`.
  - `ReservationPresenter.toHttp(details: ReservationDetails, viewer: Actor, now: Date)`. O `passenger.document` é mascarado, exceto para ADMIN. O `isExpired` é calculado com `now`.
  - `abstract class IdempotencyStore { begin(userId, key, requestHash): Promise<{ state: 'new' } | { state: 'replay'; status: number; body: unknown } | { state: 'conflict' } | { state: 'in_progress' }>; complete(userId, key, status, body): Promise<void> }`.
    - A implementação Prisma faz `INSERT … ON CONFLICT DO NOTHING` na PK `(userId, key)`, o que serializa chamadas paralelas.
    - Para `in_progress`, o interceptor faz polling a cada 100 ms, até 3 s, e devolve o replay.
  - O `IdempotencyInterceptor` atua só no `POST /reservations` e só quando o header `Idempotency-Key` existe. O hash é `sha256(JSON canônico do body)`. Chave reutilizada com outro body dá 422 `IDEMPOTENCY_KEY_REUSED`.

- [ ] **Passo 1: Escrever os testes de integração que falham.** Este é o teste de integração exigido pelo PDF, mais o de race condition.
  - `cria reserva passando por controller, use case e repositório e persiste PENDING`: POST, depois GET no id; o status é `PENDING` e há uma linha no banco.
  - `VIEWER não cria reserva (403 FORBIDDEN_ACTION)`.
  - `CPF inválido retorna 422 com field passenger.document e mensagem exata`.
  - `partySize acima da capacidade retorna 422 PARTY_SIZE_EXCEEDS_CAPACITY`.
  - `duas confirmações concorrentes no mesmo slot: exatamente uma 200 e outra 409 SLOT_ALREADY_BOOKED`: duas PENDING e `Promise.all` de dois PATCH confirm.
  - `confirmar recusa os demais pendentes (rejectedCount) e eles aparecem CANCELLED com motivo de conflito`.
  - `cancelar a menos de 4h retorna 422 CANCELLATION_WINDOW_CLOSED`.
  - `mesmo Idempotency-Key em paralelo cria uma única reserva e ambas respostas têm o mesmo id`.
  - `mesmo Idempotency-Key com body diferente retorna 422 IDEMPOTENCY_KEY_REUSED`.
  - `GET /reservations?page=99 retorna data [] com meta.total correto; pageSize=51 retorna 422`.
  - `documento vem mascarado para AGENT e completo para ADMIN`.
- [ ] **Passo 2: Rodar e ver falhar.** `pnpm --filter api test:e2e -- reservations`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.**
- [ ] **Passo 4: Rodar e ver passar.** Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(api): reservation endpoints with idempotent create and role-aware presenter`

---

### Task 15 (Tarefa 15): Handlers de domain events (histórico, log e e-mail via porta Mailer)

**Arquivos:**
- Criar:
  - `apps/api/src/modules/reservations/domain/reservation/application/subscribers/{record-status-history.handler.ts,log-reservation-confirmed.handler.ts,send-reservation-email.handler.ts}`
  - `apps/api/src/modules/notifications/domain/mailer.ts`, `notifications/infra/console-mailer.ts`, `notifications/notifications.module.ts`
  - `apps/api/src/infra/events/events.module.ts`, que registra os handlers no `DomainEvents` no `onModuleInit`
  - `test/fakes/fake-mailer.ts`
- Testes: os specs unitários dos três handlers e um caso em `reservations.e2e-spec.ts`

**Interfaces:**
- Produz:
  - `abstract class Mailer { send(msg: { to: string; subject: string; html: string; text: string }): Promise<void> }`
  - `ConsoleMailer` loga `[Mailer] to=… subject="…"` com pino. O `BrevoMailer` entra no Plano 4.
  - `RecordStatusHistoryHandler` é **pré-commit**, para todos os `reservation.*`. Chama `ReservationHistoryRepository.append` com `actorKind = actorId ? 'USER' : 'SYSTEM'`.
  - `LogReservationConfirmedHandler` é **pós-commit**, para `reservation.confirmed`. Loga `{ event: 'reservation.confirmed', reservationId, code, slotId, actorId }`.
  - `SendReservationEmailHandler` é **pós-commit**, para `reservation.confirmed` e `reservation.cancelled`.
    - Assunto da confirmação: `` `Reserva ${code} confirmada: ${resource.name}, ${dd/MM HH:mm}` ``.
    - Assunto do cancelamento: `` `Reserva ${code} cancelada` ``.
    - Usa `ReservationDetailsReader` para montar o corpo. Uma falha de envio é logada e não propaga (garantido pelo pós-commit).

- [ ] **Passo 1: Escrever os testes que falham.**
  - `histórico grava USER na confirmação e SYSTEM no cancelamento por conflito`.
  - `log de ReservationConfirmed contém code e actorId`.
  - `e-mail de confirmação vai para o passageiro principal com assunto exato`.
  - `GET /reservations/:id/history lista PENDING→CONFIRMED com nome do ator` (integração).
  - `falha do Mailer não desfaz a confirmação`: na integração, com um `Mailer` que lança, o PATCH confirm dá 200 e o status fica CONFIRMED.
- [ ] **Passo 2: Rodar e ver falhar.** `pnpm --filter api test -- handler && pnpm --filter api test:e2e -- reservations`. Esperado: FAIL.
- [ ] **Passo 3: Implementar e registrar os handlers.**
- [ ] **Passo 4: Rodar e ver passar.** Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(api): domain event handlers for status history, logging and email`

---

### Task 16 (Tarefa 16): Seed de reset, export do OpenAPI e README da API

**Arquivos:**
- Criar:
  - `apps/api/prisma/seed.ts`, `prisma/seed-data/{users.ts,resources.ts}`
  - `apps/api/scripts/export-openapi.ts`
  - `apps/api/openapi.json` (gerado e versionado)
- Modificar:
  - `apps/api/package.json` (`prisma.seed`, script `openapi:export`)
  - `README.md` (seção provisória "Rodando a API")
- Teste: `test/integration/seed.e2e-spec.ts`

**Interfaces:**
- Produz:
  - `seed(prisma, now = new Date())`: trunca e recria. O parâmetro `now` permite um teste determinístico.
  - **Usuários:** `admin@apex.dev` (ADMIN, "Helena Duarte"), `agent@apex.dev` (AGENT, "Marina Alves"), `agent2@apex.dev` (AGENT, "Rafael Costa"), `viewer@apex.dev` (VIEWER, "Lucas Prado"), todos com a senha `Apex@2026!`.
  - **Os 13 recursos da spec** (seção 7), com `coverImage` e `gallery` em `/resources/<slug>/cover.webp`, `1.webp`… (os arquivos chegam no Plano 5).
  - **Slots:** de `D−2` a `D+7`, entre 06:00 e 23:00 de Brasília, de 1 em 1h para salas e gates, blocos de 2h para hangares e 30 min para serviços (uma amostra por recurso por dia, não a grade inteira; uns 8 por recurso por dia).
  - **Reservas** cobrindo:
    - os 5 status;
    - 3 PENDING disputando o mesmo slot da Sala VIP Aurora em `D+1 15:00`;
    - uma CONFIRMED com início em `now + 2h40` (cancelamento bloqueado);
    - uma CHECKED_IN em andamento;
    - COMPLETED e CANCELLED no passado, com histórico coerente (registros de `ReservationStatusChange` gravados pelo seed);
    - uma PENDING expirada (slot passado).
  - `pnpm --filter api openapi:export` sobe o app em memória e grava o `openapi.json` ordenado (estável para diff).

- [ ] **Passo 1: Escrever o teste que falha.**
  - `seed cria 4 usuários, 13 recursos, reservas em todos os status e é reexecutável`: rodar duas vezes seguidas, sem erro e com as mesmas contagens.
  - `seed contém 3 PENDING no mesmo slot`.
- [ ] **Passo 2: Rodar e ver falhar.** `pnpm --filter api test:e2e -- seed`. Esperado: FAIL.
- [ ] **Passo 3: Implementar o seed e o script de export.** Atualizar o README com a seção **"Rodando localmente"**, testada do zero num clone limpo:
  - pré-requisitos: Node 22 (`.nvmrc`), pnpm 12 (`corepack enable`; a versão vem do `packageManager`), Docker;
  - `pnpm install`
  - `pnpm setup` (gera os `.env` a partir dos `.env.example`)
  - `pnpm db:up`
  - `pnpm db:migrate`
  - `pnpm db:seed`
  - `pnpm --filter api dev`
  - o link `/docs`
  - as credenciais
  - tabela de variáveis de ambiente: nome, obrigatória ou default, o que é;
  - "Problemas comuns": porta 5433 ocupada (trocar com `APEX_DB_PORT`), Docker parado, env inválida (mostrando a mensagem de erro do boot).
- [ ] **Passo 4: Verificar.**
  - `pnpm --filter api test:e2e -- seed`: PASS.
  - `pnpm turbo lint typecheck test && pnpm --filter api test:e2e`: tudo verde.
  - `pnpm --filter api openapi:export && git diff --exit-code apps/api/openapi.json`: limpo na segunda execução.
- [ ] **Passo 5: Commit.** `feat(api): reset seed with demo scenarios, openapi export and setup docs`

---

## Fim do Plano 1: critério de pronto

- `pnpm turbo lint typecheck test` e `pnpm --filter api test:e2e` estão verdes. A saída é colada no resumo da fase (superpowers:verification-before-completion).
- O Swagger em `/docs` lista todos os endpoints da seção 8.2, exceto SSE e Google (Planos 4 e 6).
- `superpowers:requesting-code-review` sobre o branch, antes de iniciar o Plano 2.
