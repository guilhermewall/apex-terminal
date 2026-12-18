# Apex Terminal: Design do sistema de reservas

- **Data:** 2026-12-17
- **Status:** aprovado pelo usuário em 2026-12-17
- **Origem:** teste técnico "Desenvolvedor(a) Sênior, TBTG" (PDF "Teste Dev Senior - TBTG"), conversa de brainstorming e protótipo aprovado
- **Protótipo visual (aprovado):** https://claude.ai/artifact/WCzKYwyTZhW7pGTy5UxzLA (16 telas: desktop e mobile)
- **Tokens e padrões visuais:** [`docs/design/design-tokens.md`](../../design/design-tokens.md)

---

## 1. Intenção e o porquê

A Apex Terminal opera um terminal de aviação executiva. Passageiros VIP, tripulações e prestadores de serviço reservam **slots**: salas VIP, gates, hangares e serviços de solo (combustível, catering, handling) numa janela de horário. Não há compra. O produto é a reserva e o seu ciclo de vida.

O objetivo é entregar o **módulo de reservas do backend ao frontend** para o teste técnico sênior e tirar nota máxima nos critérios do PDF:

- modelagem de domínio rica;
- separação de camadas;
- segurança por role;
- testes dos casos críticos;
- erros consistentes;
- App Router bem usado;
- UX funcional;
- integração com a API;
- README honesto;
- histórico de commits coerente.

Também queremos ir além com acabamento de produção (deploy, CI/CD, tempo real, página pública, painel de admin), **sem sacrificar a qualidade do que é avaliado**.

O usuário decidiu **fazer todo o escopo abaixo**. A ordem de implementação garante que o núcleo do PDF fique pronto e testado antes dos extras (seção 14).

## 2. Objetivos, não-objetivos e anti-objetivos

### Objetivos
1. Atender 100% dos requisitos obrigatórios do PDF (backend, frontend, testes, README, credenciais de exemplo).
2. Atender todos os "pontos que diferenciam" do PDF:
   - Domain Events com handler real;
   - erros de domínio tipados;
   - presenters separados de mappers;
   - testes descritivos;
   - tratamento explícito de race condition;
   - uso inteligente de `cache()`, `revalidatePath` e `revalidateTag`;
   - DTO de entrada separado do domínio.
3. Extras aprovados (seção 9):
   - página pública de disponibilidade;
   - capacidade e número de pessoas;
   - histórico de status;
   - gestão de slots pelo ADMIN com painel contextual;
   - idempotência;
   - refresh token;
   - SSE;
   - e-mail via porta Mailer (Brevo);
   - CI/CD com deploy (Render, Vercel e Neon);
   - login com Google (por último).
4. Interface responsiva (desktop e mobile) fiel ao protótipo aprovado.

### Não-objetivos
- CRUD de usuários: os usuários vêm do seed. O Google login cria VIEWER.
- Remarcar ou editar reserva: o fluxo é cancelar e criar outra.
- Dashboard com métricas: excluído pelo PDF.
- Upload de arquivos (excluído pelo PDF): as imagens são estáticas, no repositório.
- Internacionalização: a interface é só em pt-BR.
- Testes E2E: o PDF dispensa, e testes E2E não entram.
- Multi-terminal: existe um único terminal, sem campo de localização.
- Pontos e fidelidade.

### Anti-objetivos (fracasso mesmo que "funcione")
- **Domínio anêmico.** Regras dentro de controllers, services do Nest ou do Prisma.
- **Use cases acoplados ao framework**, com decorators do Nest ou Prisma importados no domínio ou na aplicação.
- **Excesso de `"use client"`.** Páginas inteiras como Client Component, ou React Query empurrando tudo para o cliente.
- **Token acessível ao JavaScript do navegador**, em localStorage ou cookie não httpOnly.
- **Dados de reserva ou passageiro expostos sem autenticação**, inclusive na página pública.
- **Extras que quebram ou deixam o obrigatório pela metade.**
- **Um commit gigante.**

## 3. Restrições

- **Stack obrigatória:** NestJS, DDD, Prisma, Zod 4, Vitest e **Next.js 15** (App Router, **não** 16, **não** Pages Router).
- **Estrutura de camadas exigida pelo PDF**, seguida literalmente:

  ```
  src/modules/reservations/
    domain/reservation/
      enterprise/entities/
      application/use-cases/
      application/use-cases/errors/
      application/repositories/
    infra/database/repositories/
    infra/database/mappers/
    interfaces/http/controllers/
    interfaces/http/presenters/
  ```

  Árvore exata do PDF: `errors/` fica **dentro** de `use-cases/`; `repositories/` é **irmã** de `use-cases/` dentro de `application/`; e `application/` fica dentro de `domain/reservation/`, ao lado de `enterprise/`. O módulo `slots` replica a mesma forma (`domain/slot/...`).
- **Um controller por endpoint.**
- **Zod 4 para todos os DTOs de entrada.** Erros de validação retornam `field` e `message` legíveis.
- **Swagger documentando os endpoints.**
- **Entrega:** um repositório Git com README, setup local sem fricção e credenciais de exemplo dos 3 roles.
- **Fuso:** tudo é gravado em UTC e exibido em `America/Sao_Paulo`. O filtro de "data" interpreta o dia local de São Paulo.

## 4. Abordagens consideradas (integração front ↔ API e autenticação)

| | Abordagem | Trade-off |
|---|---|---|
| **A** ✅ | **BFF: o navegador só fala com o Next.** Access e refresh token em cookies httpOnly no domínio do Next; Server Components e Server Actions chamam a API Nest com `Authorization: Bearer`; o refresh roda no servidor; o SSE usa ticket de uso único direto na API. | Um pouco mais de código (cliente de API do servidor e endpoint de ticket). Em troca: o token nunca chega ao JS, Server Components autenticados funcionam naturalmente e não há CORS nas chamadas normais. |
| B | O navegador chama a API direto, com o token em memória ou localStorage. | É o mais simples, mas tudo vira Client Component (contra o critério do App Router), há risco de XSS com o token, CORS é obrigatório e o SSE fica com o token na URL. |
| C | Sessão do lado do Next (Auth.js). | Traz sessão e Google prontos, mas esconde o JWT que o PDF quer explícito (`userId` e `role` no token, guards no Nest) e cria duas fontes de autenticação. |

**Escolhida: A** (decisão do usuário). É a que melhor pontua em "Integração com API", "Segurança" e "Uso correto do App Router".

Outras decisões do "como", tomadas na conversa:
- **Monorepo:** pnpm workspaces e Turborepo.
- **Contratos:** pacote `packages/contracts` com os schemas Zod compartilhados, para que um contrato divergente quebre o build.
- **Banco:** Postgres. Local com docker-compose, produção no Neon.
- **Hospedagem:** API no Render, web na Vercel.
- **Cache:** sem Redis.

## 5. Arquitetura geral

```
apex-terminal/
  apps/
    api/          NestJS 11 (DDD), Prisma, Postgres, Vitest
    web/          Next.js 15 App Router, Tailwind CSS v4, Vitest + Testing Library
  packages/
    contracts/    Schemas Zod 4 (entrada e saída HTTP), enums, tipos inferidos, códigos de erro
    tsconfig/     tsconfigs base compartilhados
    eslint-config/ (opcional; pode ser config na raiz)
  docs/
    superpowers/specs/   este documento
    superpowers/plans/   planos de implementação
    design/design-tokens.md
  docker-compose.yml     Postgres 16 local
  turbo.json, pnpm-workspace.yaml, package.json
  .github/workflows/     CI e CD
  README.md, CREDITS.md
```

- **Node 22 LTS e pnpm 12 (versão fixada em `packageManager`).** O TypeScript é `strict` em todos os pacotes.
- **Execução:** `turbo run lint typecheck test build` executa tudo em paralelo, com cache.
- **Fluxo de uma requisição autenticada:**

```
Navegador ──(cookie httpOnly)──▶ Next (Server Component / Server Action / Route Handler)
                                      │ Authorization: Bearer <access>
                                      ▼
                                 API Nest ──▶ Use case ──▶ Repositório (abstrato) ──▶ Prisma ──▶ Postgres
                                      │
                                      └─ Domain events ─▶ handlers (log, histórico, e-mail, SSE, revalidação)
Navegador ──(EventSource ?ticket=)──▶ API Nest /events/stream   (tempo real, sem passar pela Vercel)
```

## 6. Domínio

### 6.1 Agregados, entidades e value objects

**Reservation (AggregateRoot)**, no módulo `reservations`.

Campos:
- `id`;
- `code` (`APX-XXXX`, legível, único);
- `slotId`;
- `passenger: Passenger`;
- `partySize`;
- `status`;
- `notes?`;
- `createdBy`, `confirmedBy?`, `checkedInBy?`, `completedBy?`, `cancelledBy?`;
- `cancellationReason?`;
- `createdAt`, `updatedAt`;
- os timestamps de cada transição.

Métodos de domínio. Cada um valida a transição e as regras e registra o domain event:
- `Reservation.create(props, ctx)` cria em `PENDING` e registra `ReservationCreated`.
- `confirm(actor, now)`: PENDING → CONFIRMED. Registra `ReservationConfirmed`.
- `checkIn(actor, now)`: CONFIRMED → CHECKED_IN. Registra `ReservationCheckedIn`.
- `complete(actor, now)`: CHECKED_IN → COMPLETED, só a partir de `slot.startsAt`. Registra `ReservationCompleted`.
- `cancel(actor, now, slotStartsAt, reason?)`: PENDING ou CONFIRMED → CANCELLED, só se `now ≤ startsAt − 4h`. Registra `ReservationCancelled`.
- `cancelDueToConflict(winnerCode, now)`: PENDING → CANCELLED por sistema, **sem a regra de 4h**, com o motivo "Conflito: slot confirmado para APX-…". Registra `ReservationCancelled` com `cause: 'SLOT_CONFLICT'`.
- **Imutabilidade:** qualquer mutação em COMPLETED ou CANCELLED gera `ReservationImmutableError`.

**Passenger** (entidade filha da reserva, com identidade própria):
- `fullName`;
- `document` (CPF de 11 dígitos validado, ou passaporte de 6 a 9 caracteres alfanuméricos);
- `email`;
- `aircraftRegistration?` (matrícula, por exemplo PR-BNG).

Na interface, o rótulo é **"Passageiro principal"**. No domínio e na API o nome continua `Passenger`, como no PDF.

**Slot**, no módulo `slots`:
- `id`, `resourceId`, `startsAt`, `endsAt` (`endsAt > startsAt`);
- `createdBy`, `deletedAt?` (remoção lógica).

O slot representa a janela reservável de um recurso. O PDF diz "Slot representa o recurso" e também fala em conflito por "data + hora + recurso". Modelamos Slot como recurso mais janela de tempo e registramos essa interpretação no README.

**Resource** (entidade extra), no módulo `slots`:
- `id`, `slug`;
- `name` (Sala VIP Aurora);
- `type`: `VIP_LOUNGE | GATE | HANGAR | FUEL | CATERING | HANDLING`;
- `capacity?`: pessoas, para salas e gates. É `null` em hangares (o `capacityLabel` diz "1 aeronave") e em serviços;
- `location` (Terminal E, piso 2);
- `description`;
- `amenities[]`;
- `coverImage`;
- `gallery[]` (caminhos estáticos).

**Value objects:**
- `ReservationCode`;
- `PartySize` (inteiro de 1 a 50). **Decisão nossa:** `partySize` é **obrigatório** quando o recurso tem `capacity` (salas VIP e gates) e **nulo** quando não tem (hangares e serviços). Nesses casos o formulário não mostra o stepper e a listagem mostra "—". A regra R7 só se aplica quando há capacidade;
- `Document` (CPF ou passaporte);
- `Email`;
- `TimeWindow` (início e fim; sabe calcular sobreposição e duração);
- `UniqueEntityId`.

### 6.2 Regras de negócio

| # | Regra | Onde é garantida | Erro |
|---|---|---|---|
| R1 | No máximo **uma reserva CONFIRMED por slot** | Use case de confirmação, mais **índice único parcial** no banco: `UNIQUE (slot_id) WHERE status IN ('CONFIRMED','CHECKED_IN','COMPLETED')` | `SlotAlreadyBookedError` (409) |
| R2 | Cancelar só com **4h ou mais de antecedência** do `startsAt` | `Reservation.cancel` | `CancellationWindowClosedError` (422) |
| R3 | Só **AGENT e ADMIN** confirmam, fazem check-in, concluem, cancelam e criam reservas | Guard de role no controller e checagem no use case (`actor.role`) | `ForbiddenActionError` (403) |
| R4 | COMPLETED e CANCELLED são **imutáveis** | Entidade | `ReservationImmutableError` (422) |
| R5 | Confirmar dispara **`ReservationConfirmed`** | Entidade, publicado após o commit | n/a |
| R6 | Transição de status inválida (por exemplo, check-in de PENDING) | Máquina de estados na entidade | `InvalidStatusTransitionError` (422) |
| R7 | `partySize ≤ resource.capacity` quando a capacidade existe | Use case de criação | `PartySizeExceedsCapacityError` (422) |
| R8 | Não criar reserva em slot passado, removido ou já confirmado para outra reserva | Use case de criação | `SlotNotAvailableError` (409) |
| R9 | Concluir só a partir de `startsAt` | `Reservation.complete` | `ReservationNotStartedError` (422) |
| R10 | Slots do mesmo recurso **não se sobrepõem** | Use case, mais **exclusion constraint** `EXCLUDE USING gist (resource_id WITH =, tstzrange(starts_at, ends_at) WITH &&) WHERE (deleted_at IS NULL)` (extensão `btree_gist`) | `SlotOverlapError` (409) |
| R11 | Remover slot só se ele **não tiver reserva não cancelada** | Use case | `SlotHasReservationsError` (409) |
| R12 | Ao confirmar uma reserva, os **outros pedidos PENDING do mesmo slot são cancelados por conflito**, na mesma transação | Use case de confirmação (via `TransactionManager`) | n/a (o resultado informa quantos foram recusados) |

Várias reservas **PENDING** podem disputar o mesmo slot, porque a R1 só restringe confirmadas. A interface mostra esses pedidos em âmbar no admin.

**Decisões nossas sobre bordas do ciclo de vida:**
- **R1, leitura exata:** o índice cobre CONFIRMED, CHECKED_IN e COMPLETED, ou seja, "uma reserva ativa ou já usada por slot". Uma reserva que passou de CONFIRMED para CHECKED_IN continua ocupando o slot. O README diz isso. A regra (`OCCUPYING_STATUSES`/`occupiesSlot`) fica em `packages/contracts`, compartilhada por reservations, slots e o painel web, para slots não depender de reservations.
- **"Livre":** na página pública e em `GET /slots`, um slot é livre quando não tem reserva CONFIRMED, CHECKED_IN ou COMPLETED, não foi removido e ainda não começou. Pedidos PENDING **não** ocupam o slot. Não há empilhamento de pedidos pelo público, porque o visitante não cria reservas; só AGENT e ADMIN criam.
- **Janelas de tempo:**
  - criar ou confirmar só antes de `startsAt`, senão `SlotAlreadyStartedError` (422);
  - check-in de `startsAt − 2h` até `endsAt`, senão `CheckInWindowError` (422);
  - concluir a partir de `startsAt` (R9).
- **Pendentes vencidos:** uma reserva PENDING cujo slot já começou continua PENDING no banco, mas a API devolve `isExpired: true` e a interface mostra o selo "Expirada", sem ações além de leitura. No README, em "com mais tempo": job que cancela pendentes vencidos automaticamente.

### 6.3 Race condition (diferencial explícito do PDF)

Dois agentes podem confirmar, ao mesmo tempo, reservas diferentes do mesmo slot. A defesa tem camadas, da mais amigável à mais dura:

1. **Use case (checagem de domínio):** `hasOccupying` e `wasCancelledByConflict` devolvem `SlotAlreadyBookedError` no caso comum, com a mensagem certa para o usuário.
2. **Trava da linha do slot e releitura:** toda transição de ciclo de vida (confirmar, check-in, concluir, cancelar), além de criar reserva e remover slot, roda numa transação que faz `SELECT ... FOR UPDATE` no slot (`SlotsRepository.findByIdForUpdate`, com `SET LOCAL lock_timeout = '5s'`) e **relê a reserva depois da trava**. Quem chega depois espera o commit do primeiro e decide sobre o estado já confirmado. A criação de slots serializa por recurso (`FOR NO KEY UPDATE` na linha do recurso), porque dois inserts sobrepostos se esperariam em ciclo na exclusion constraint e o Postgres abortaria um com deadlock.
3. **Constraints do banco (última linha):** o índice único parcial da R1 (P2002 traduzido para `SlotAlreadyBookedError`), a exclusion constraint da R10 (`slot_no_overlap`, 23P01 traduzido para `SlotOverlapError`) e os CHECKs. Um `lock_timeout` estourado (55P03) vira `409 CONCURRENT_OPERATION`. O repositório lança o erro tipado e o use case o converte em `left` **fora** do `run`, depois do rollback (contrato do `TransactionManager`).
4. **Transação:** confirmar e cancelar os pedidos conflitantes (R12) acontece numa única transação, para nunca sobrar um "confirmado + pendentes órfãos" pela metade.

Por que a trava, e não só o índice: as constraints impedem dois ocupantes, mas **não impedem a atualização perdida na mesma linha**. Na revisão da Task 11 apareceu o caso confirmar × cancelar: as duas leem a reserva `PENDING`, uma grava `CANCELLED` e a outra, com a leitura velha, grava `CONFIRMED` por cima, ressuscitando uma reserva cancelada sem violar nenhuma constraint. A trava no slot mais a releitura fecham isso. O README registra a decisão em "Decisões e desvios".

Testes de integração dedicados disparam confirmações concorrentes (`Promise.all`, HTTP real) no mesmo slot, e `POST /slots` concorrentes com janelas sobrepostas, e verificam que exatamente uma vence e a outra recebe 409.

### 6.4 Domain events

Eventos:
- `ReservationCreated`, `ReservationConfirmed`, `ReservationCheckedIn`, `ReservationCompleted`, `ReservationCancelled`;
- `SlotCreated`, `SlotRemoved`.

Mecânica:
- O agregado registra os eventos em `domainEvents[]`. O repositório (ou a unidade de trabalho), **depois do commit**, entrega os eventos a um `DomainEvents` dispatcher em memória.
- Esse dispatcher é uma interface no domínio. A implementação em infra usa um registro simples ou o `@nestjs/event-emitter` atrás da interface.
- **Handlers reais:**
  - `LogReservationConfirmedHandler`: log estruturado com pino. É o que o PDF exige.
  - `RecordStatusHistoryHandler`: grava `ReservationStatusChange` com de, para, ator, quando e motivo. Alimenta `GET /reservations/:id/history`.
  - `SendReservationEmailHandler`: confirmação e cancelamento, via a porta `Mailer`.
  - `PublishRealtimeEventHandler`: publica no barramento SSE.
  - `RevalidateWebCacheHandler`: chama `POST {WEB_URL}/api/revalidate` com segredo, para invalidar as tags `slots` e `reservations` no Next.

**Decisão nossa, documentada no README:** a entrega em memória após o commit é suficiente aqui. "Com mais tempo" usaríamos o padrão **outbox**, para ter garantia de entrega se o processo morrer entre o commit e o handler.

**Exceção:** o histórico de status precisa de consistência forte. Por isso o `RecordStatusHistoryHandler` roda **dentro** da mesma transação, como handler síncrono pré-commit. O plano detalha o mecanismo.

### 6.5 Camada de aplicação

- **Use cases** (um arquivo cada, classes puras sem decorators do Nest; a injeção é feita no módulo de infra):
  - Reservas: `CreateReservation`, `ListReservations`, `GetReservationById`, `GetReservationHistory`, `ConfirmReservation`, `CheckInReservation`, `CompleteReservation`, `CancelReservation`.
  - Slots: `ListResources`, `GetResource`, `ListAvailableSlots`, `GetSlotBoard` (admin), `CreateSlot`, `RemoveSlot`.
  - Identidade: `AuthenticateUser`, `RefreshSession`, `RevokeSession`, `GetCurrentUser`, `IssueRealtimeTicket`, `AuthenticateWithGoogle`.
- **Retorno funcional:** `Either<DomainError, Result>`, com os helpers `left` e `right`. Os controllers mapeiam cada erro tipado para HTTP num único lugar (exception mapper ou presenter de erro).
- **Portas** (abstract classes no domínio):
  - `ReservationsRepository`, `SlotsRepository`, `ResourcesRepository`, `UsersRepository`, `RefreshTokensRepository`, `IdempotencyStore`;
  - `TransactionManager`;
  - `DateProvider` (relógio injetável; essencial para testar a regra de 4h);
  - `Mailer`;
  - `RealtimePublisher`;
  - `HashComparer` e `Hasher`;
  - `Encrypter` (JWT);
  - `CodeGenerator`.
- **Erros de domínio:** classes nomeadas que estendem `DomainError`, com um `code` estável (por exemplo `SLOT_ALREADY_BOOKED`). Esses códigos ficam em `packages/contracts`, para o front reagir por código e não por texto.

### 6.6 Módulos Nest (bounded contexts)

```
apps/api/src/
  core/                 Entity, AggregateRoot, UniqueEntityId, Either, DomainEvents, DomainError, WatchedList (se preciso)
  modules/
    reservations/       (estrutura exata do PDF)
    slots/              resources e slots (mesma estrutura de camadas)
    identity/           usuários, auth (JWT access e refresh), Google, ticket de tempo real
    realtime/           gateway SSE (infra/interface)
    notifications/      Mailer (Console, Brevo)
  infra/
    database/prisma/    PrismaService, schema, migrations, seed
    http/               ZodValidationPipe, filtro de erros, guards, decorators (@CurrentUser, @Roles, @Public)
    env/                schema Zod do ambiente, validado no boot
    logging/            nestjs-pino, request-id
```

## 7. Persistência (Prisma e Postgres)

Esboço do schema. Os nomes finais ficam a critério do builder, mantendo a coerência:

- `User`: id, name, email (único), passwordHash (nulo para Google), role (`ADMIN | AGENT | VIEWER`), googleId?, createdAt.
- `RefreshToken`: id, userId, tokenHash, familyId, expiresAt, revokedAt?, replacedById?, createdAt.
- `Resource`: id, slug (único), name, type, capacity?, capacityLabel?, location, description, amenities (text[]), coverImage, gallery (text[]).
- `Slot`: id, resourceId → Resource, startsAt (timestamptz), endsAt (timestamptz), createdById, deletedAt?, createdAt.
  - Constraint: `CHECK (ends_at > starts_at)` mais a exclusion constraint da R10.
- `Reservation`: id, code (único), slotId → Slot, status, partySize, notes?, passenger* (colunas embutidas: passengerName, passengerDocument, passengerEmail, aircraftRegistration?), createdById, confirmedById?, checkedInById?, completedById?, cancelledById?, cancellationReason?, timestamps de cada transição, createdAt, updatedAt.
  - O índice único parcial da R1.
  - Índices em (status), (slotId) e (createdAt).
  - O Passenger fica em colunas embutidas porque é parte do agregado. O mapper monta a entidade.
- `ReservationStatusChange`: id, reservationId, fromStatus?, toStatus, actorId?, actorKind (`USER | SYSTEM`), reason?, occurredAt.
- `IdempotencyKey`: key, userId, requestHash, responseStatus, responseBody (jsonb), createdAt, expiresAt. Chave primária composta: (userId, key).

**Migrations:**
- Geradas pelo Prisma.
- **Mais uma migration SQL escrita à mão** para: o índice parcial, a extensão `btree_gist`, a exclusion constraint e o check de `ends_at > starts_at`. O Prisma não expressa essas regras no schema; elas ficam documentadas no próprio schema por comentário.

**Seed** (`pnpm db:seed`): é do tipo **reset**. Apaga os dados de domínio (truncate) e recria tudo relativo à data atual. Rodar de novo sempre deixa o banco num estado demonstrável. Em produção (Neon), o pre-deploy do Render roda **só** `migrate deploy`. O seed de produção roda por um **workflow agendado do GitHub Actions ("demo-reset"), todo dia às 06:00 BRT** e manualmente via `workflow_dispatch`, para o avaliador sempre encontrar slots futuros. Conteúdo:
- **Usuários:** `admin@apex.dev` (ADMIN), `agent@apex.dev` (AGENT, "Marina Alves"), `agent2@apex.dev` (AGENT), `viewer@apex.dev` (VIEWER). A senha comum fica no README.
- **Recursos:** os 13 do protótipo.
  - Salas VIP: Aurora (capacidade 12), Boreal (6), Austral (20).
  - Gates E1, E2 e E4 (16 cada).
  - Hangares 1, 3 e 5 (1 aeronave).
  - Serviços: abastecimento Jet A-1, catering de bordo, handling e bagagens.
- **Slots:** dos próximos 7 dias mais 2 dias passados, relativos à data em que o seed roda.
- **Reservas:** em **todos** os status, incluindo:
  - um slot com 3 pedidos PENDING disputando;
  - reservas a menos de 4h do início (para demonstrar o bloqueio);
  - concluídas e canceladas com histórico.

## 8. API HTTP

### 8.1 Convenções

**Base e documentação:**
- Sem prefixo de versão: `/`.
- Swagger em `/docs`, gerado a partir dos schemas Zod 4 (`z.toJSONSchema` ou integração equivalente).
- Cada rota documenta também os erros: o envelope `errorResponseSchema` e os códigos que pode devolver, agrupados pelo status do mapa de erros.
- `openapi.json` exportado por script, para o CI checar se a documentação ficou desatualizada.

**Autenticação:**
- `Authorization: Bearer <access JWT>`.
- O payload do access token tem `sub` (userId), `role` e `name`. Vale **15 minutos** e é assinado em HS256 com `JWT_SECRET`.
- O refresh token é opaco e aleatório, guardado como hash, vale 7 dias, com **rotação** e **detecção de reuso**: se um token já usado for reapresentado, toda a família é revogada.

**Formato de erro único:**

```json
{ "statusCode": 422, "code": "VALIDATION_ERROR", "message": "Dados inválidos.",
  "fields": [{ "field": "passenger.document", "message": "Informe o CPF completo (11 dígitos) ou o número do passaporte." }] }
```

Mensagens em pt-BR. O `code` vem do catálogo em `packages/contracts`.

**Paginação:**
- Parâmetros `page` e `pageSize` (padrão 10, máximo 50).
- Resposta no formato `{ data, meta: { page, pageSize, total, totalPages } }`.
- Paginação por offset com números de página. A escolha é justificada no README: a página fica na URL, é compartilhável e funciona em Server Components.

**Datas:** ISO 8601 em UTC na API. O filtro `date=YYYY-MM-DD` é interpretado como dia local `America/Sao_Paulo`.

**Rate limit:** `@nestjs/throttler` em `/auth/login`, `/auth/refresh` e `/events/ticket`.

**Idempotência:**
- Vale para `POST /reservations` com o header `Idempotency-Key` (UUID).
- Mesma chave e mesmo corpo: devolve a resposta guardada.
- Mesma chave com corpo diferente: `IDEMPOTENCY_KEY_REUSED` (422).
- A chave expira em 24h.
- O front gera uma chave por tentativa de envio do formulário e reaproveita a mesma nos retries.

**Privacidade:** o documento do passageiro é mascarado (`***.456.789-**`) para AGENT e VIEWER e aparece completo para ADMIN. A regra fica no presenter.

### 8.2 Endpoints

| Método | Rota | Acesso | Descrição |
|---|---|---|---|
| POST | `/auth/login` | público (rate limit) | E-mail e senha. Responde `{ accessToken, refreshToken, user }` |
| POST | `/auth/refresh` | público (rate limit) | Rotaciona os tokens |
| POST | `/auth/logout` | público (refresh token no corpo) | Revoga a família do refresh token. O refresh token é a credencial: o logout precisa funcionar com o access token já expirado. Idempotente (200 mesmo com token desconhecido) |
| GET | `/auth/me` | autenticado | Usuário atual |
| GET | `/auth/google` · `/auth/google/callback` · POST `/auth/google/exchange` | público | Google OAuth. O callback redireciona ao web com um código de uso único, e o web troca esse código no servidor. **Último extra** |
| GET | `/resources` | **público** | Recursos com capacidade, capa e galeria (sem dado de reserva) |
| GET | `/resources/:id` | **público** | Recurso com galeria, comodidades e descrição |
| GET | `/slots` | **público** | Slots livres. Filtros: `date`, `resourceType`, `resourceId`, `partySize`. **Sem nenhum dado de reserva** |
| GET | `/slots/board` | ADMIN | Mapa do dia: slots por recurso com status agregado (`FREE`, `PENDING`, `CONFIRMED`, `CHECKED_IN`, `COMPLETED`, `CANCELLED`) e `pendingCount` |
| POST | `/slots` | ADMIN | Cria slot (R10) |
| DELETE | `/slots/:id` | ADMIN | Remove slot (R11), por remoção lógica |
| POST | `/reservations` | AGENT, ADMIN | Cria em PENDING (R7, R8). Aceita `Idempotency-Key` |
| GET | `/reservations` | autenticado | Lista com filtros `status`, `date`, `slotId`, `page`, `pageSize` |
| GET | `/reservations/:id` | autenticado | Detalhe (inclui slot e recurso) |
| GET | `/reservations/:id/history` | autenticado | Linha do tempo de status |
| PATCH | `/reservations/:id/confirm` | AGENT, ADMIN | → CONFIRMED (R1, R12). Responde com `rejectedCount` |
| PATCH | `/reservations/:id/checkin` | AGENT, ADMIN | → CHECKED_IN |
| PATCH | `/reservations/:id/complete` | AGENT, ADMIN | → COMPLETED (R9) |
| DELETE | `/reservations/:id` | AGENT, ADMIN | → CANCELLED (R2). Corpo opcional `{ reason }` |
| POST | `/events/ticket` | autenticado | Ticket de uso único, válido por 30s, para o SSE |
| GET | `/events/stream?ticket=` | ticket | SSE: `reservation.*`, `slot.*`, com heartbeat a cada 25s |
| GET | `/health` | público | Saúde do banco e da aplicação (Render e CI) |

**Mapeamento de erros:**

| Status | Quando |
|---|---|
| 400 | JSON malformado |
| 401 | Não autenticado ou token expirado (`TOKEN_EXPIRED`) |
| 403 | Role sem permissão |
| 404 | `ReservationNotFoundError`, `SlotNotFoundError`, `ResourceNotFoundError` |
| 409 | Conflitos (slot ocupado, sobreposição, slot com reservas) |
| 422 | Validação e regras de domínio |
| 429 | Rate limit |

## 9. Extras: comportamento

- **Página pública (`/`):**
  - mostra só disponibilidade: busca por tipo, data, horário opcional e pessoas; recursos agrupados por tipo com foto, capacidade e horários livres; galeria; FAQ com as regras reais; rodapé "© 2026 Guilherme Peixoto, Apex T.";
  - "Reservar este horário" leva para `/login?next=/reservations/new?slotId=…`;
  - visitante anônimo **não** é VIEWER.
- **Capacidade e pessoas:** o seletor de Pessoas aparece na busca e na nova reserva. Recursos que não comportam o grupo ficam esmaecidos com aviso. O erro R7 aparece no campo.
- **Histórico:** é a linha do tempo no Detalhe, com quem fez, quando e o motivo.
- **Admin Slots (`/admin/slots`):**
  - mapa do dia por recurso, com estado e seleção **na URL** (`?date=…&slot=…`);
  - painel contextual renderizado no servidor a partir de `searchParams`:
    - área vazia → novo slot pré-preenchido;
    - livre → detalhes, remover e criar reserva;
    - pendente → lista de pedidos com Confirmar (R12);
    - confirmado ou check-in → resumo com ação rápida e "Abrir reserva completa";
    - concluído ou cancelado → só leitura;
  - só o clique no mapa é Client Component; no mobile, o painel vira uma folha que sobe de baixo;
  - o menu "Slots" só aparece para ADMIN; os outros roles recebem a página 403.
- **SSE:**
  - o Client Component `LiveUpdates` pede o ticket via Server Action, abre `EventSource` na API e, ao receber evento relevante, chama `router.refresh()`;
  - mostra o indicador "Atualizando ao vivo";
  - reconecta com backoff e mostra estado degradado sem travar a página.
- **E-mail:** porta `Mailer`. O `ConsoleMailer` é o padrão (loga o e-mail); o `BrevoMailer` liga com `MAIL_PROVIDER=brevo` e `BREVO_API_KEY`. Envia na confirmação e no cancelamento, para o e-mail do passageiro principal. **Decisão do usuário:** em produção os e-mails vão para o destinatário real, sem redirecionamento. Exige remetente e domínio verificados no Brevo (o usuário configura a conta). O plano gratuito tem cerca de 300 envios por dia; uma falha de envio só gera log e nunca quebra a transação da reserva.
- **Google login:**
  - é o último item do plano;
  - o usuário novo recebe VIEWER;
  - o fluxo emite o **nosso** JWT (mesmo formato do login normal);
  - se não der tempo, vai para "com mais tempo" no README;
  - **decisão do usuário:** qualquer conta Google pode entrar como VIEWER. Risco aceito e registrado como trade-off no README: um VIEWER lê os dados das reservas, com o documento mascarado. Mitigação possível, para "com mais tempo": allowlist de domínios ou mascaramento extra para usuários vindos do Google.

## 10. Frontend (Next.js 15)

### 10.1 Rotas (App Router)

```
app/
  (public)/page.tsx                     /  página pública de disponibilidade (RSC, cache revalidate 60s + tags)
  (public)/resources/[slug]/page.tsx    galeria do recurso (pode ser modal via intercepting route; decisão do builder)
  (auth)/login/page.tsx                 /login  (aceita ?next= e ?reason=expired)
  (app)/reservations/page.tsx           /reservations  listagem
  (app)/reservations/new/page.tsx       /reservations/new  (aceita ?slotId=)
  (app)/reservations/[id]/page.tsx      /reservations/[id]  detalhe
  (app)/admin/slots/page.tsx            /admin/slots  (ADMIN)
  (app)/layout.tsx                      shell com menu (renderiza itens por role)
  api/revalidate/route.ts               webhook de revalidação chamado pela API (segredo)
  auth/google/callback/route.ts         troca o código do Google (extra)
  not-found.tsx, error.tsx, (app)/forbidden.tsx (ou equivalente)
middleware.ts                           protege /reservations/* e /admin/*
```

### 10.2 Server e Client Components

- **Padrão:** Server Component. Busca de dados no servidor com um cliente de API tipado (`lib/api/server.ts`), que lê o cookie e injeta o Bearer. Server Components **não gravam cookies** no Next 15, então **não fazem refresh**. Se receberem 401, redirecionam para `/login?reason=expired&next=…`. O refresh acontece em dois lugares (seção 10.3).
- **Client Components só onde há interação:**
  - filtros de status e data (que atualizam `searchParams`);
  - stepper de Pessoas;
  - formulário de nova reserva (`useActionState` e validação Zod no client com os mesmos schemas de `contracts`);
  - diálogo de cancelar;
  - galeria e lightbox (carrossel no mobile);
  - acordeão do FAQ;
  - clique no mapa do admin;
  - `LiveUpdates`;
  - toasts.
- **Mutações:** Server Actions, que chamam a API e depois `revalidateTag`/`revalidatePath`. O erro da API volta como estado da action e é exibido de forma clara (banner para 409; erro no campo para 422 com `fields`).
- **`cache()` do React:** em `getSession()` e `getReservation(id)`, para deduplicar o acesso no mesmo request (layout, página e `generateMetadata`).

### 10.3 Autenticação no front

- O login é uma Server Action: `POST /auth/login`, grava os cookies `apex_at` e `apex_rt` (httpOnly, `Secure`, `SameSite=Lax`, `path=/`) e redireciona para `next` ou `/reservations`.
- O middleware verifica o access token com `jose` (HS256, segredo compartilhado):
  - **expirado ou expirando em menos de 60s, com refresh disponível:** chama `/auth/refresh` e regrava os cookies na resposta. É **o único ponto de refresh proativo**, e roda uma vez por navegação, antes de qualquer Server Component. As Server Actions, se receberem 401, também podem fazer refresh, porque elas podem gravar cookies;
  - **concorrência e detecção de reuso:** prefetches e actions paralelas podem reapresentar o mesmo refresh token. A detecção de reuso tem uma **janela de tolerância de 10s**. Um token rotacionado há menos de 10s que for reapresentado recebe 401 `REFRESH_TOKEN_ROTATED` **sem** revogar a família; o cliente simplesmente usa os cookies novos. Depois de 10s, o reuso revoga a família inteira. Há testes para os dois casos;
  - **sem sessão:** redireciona para `/login?next=…`;
  - **refresh inválido:** redireciona para `/login?reason=expired&next=…`, que mostra o aviso de sessão expirada.
- O logout é uma Server Action: chama `/auth/logout` e apaga os cookies.
- O role vem da sessão (payload do token). A interface esconde ações sem permissão, **e** a API recusa com 403. A interface não é a fonte da segurança.

### 10.4 Cache (diferencial explícito do PDF)

| Dado | Estratégia |
|---|---|
| Recursos e slots públicos | `fetch` com `next: { revalidate: 60, tags: ['slots', 'resources'] }`. Invalidado por `revalidateTag('slots')` nas Server Actions e pelo webhook `/api/revalidate` quando a API muda algo |
| Listagem, detalhe e board (autenticados, por usuário) | Dinâmicos (`no-store`). Depois das mutações, `revalidatePath('/reservations')` e `revalidatePath('/reservations/[id]')`. O SSE dispara `router.refresh()` |
| Sessão e dados repetidos no mesmo request | `cache()` do React |

O README explica por que **não** há cache por tempo em dado autenticado: dado velho depois de uma ação é bug de UX.

### 10.5 Erros, loading e resiliência

- `loading.tsx` com skeletons nas rotas de dados.
- `error.tsx` com "Tentar novamente" (`reset`).
- `not-found.tsx` (404 de reserva).
- Página 403.
- Cliente de API no servidor com **retry e backoff** (2 tentativas, só para GET idempotente e erros de rede ou 5xx) e timeout.
- Fallback: a listagem mantém os últimos dados e mostra o banner "Não foi possível atualizar".
- Sessão expirada, conforme o protótipo.

### 10.6 UI

- **Fidelidade:** a interface segue o protótipo aprovado e `docs/design/design-tokens.md`, com navy `#0A2A5E`, latão só como acento e fonte Geist (Geist Mono só para códigos, matrículas e documentos).
- **Stack de UI:** Tailwind CSS v4 com tokens em `@theme`. Primitivos acessíveis estilo shadcn/ui (Radix) apenas onde ajudam: Dialog, Popover e Accordion. Ícones com `lucide-react`.
- **Componentes de destaque:**
  - `TicketCard` (recorte transparente com máscara; vertical em telas largas, horizontal em telas estreitas);
  - `StatusBadge` (cor e texto);
  - `CapacityChip`;
  - `PeopleStepper`;
  - `ResourceGallery` (mosaico, lightbox e carrossel);
  - `SlotBoard`.
- **Acessibilidade:**
  - alvos de toque de pelo menos 44px;
  - foco visível;
  - contraste AA;
  - `prefers-reduced-motion` respeitado;
  - blocos do mapa como `<button>` com `aria-label`.
- **Imagens:**
  - WebP de cerca de 1600px em `apps/web/public/resources/<slug>/`, servidas com `next/image` e `placeholder="blur"`;
  - de Unsplash ou Pexels, com licença livre e créditos em `CREDITS.md`, sem logos de empresas reais;
  - galeria completa só para 2 ou 3 recursos de destaque; os demais só com capa; serviços usam ícone;
  - **tarefa específica no plano:** Claude monta a lista de candidatas (link, autor e licença) e o usuário aprova antes do download.

## 11. Validação e contratos

- **`packages/contracts`** exporta:
  - schemas Zod 4 de entrada (`createReservationBody`, `listReservationsQuery`, `createSlotBody`, `loginBody`…) e de saída (`reservationResponse`…);
  - enums (`ReservationStatus`, `ResourceType`, `Role`);
  - o catálogo de `ErrorCode`;
  - os tipos inferidos.
- **API:** um `ZodValidationPipe` por rota converte erros do Zod para o formato padrão com `field` e `message`. Os DTOs HTTP são **separados** das entidades: o controller valida, converte para o input do use case e o presenter formata a saída.
- **Web:** valida no client com os mesmos schemas e tipa as respostas da API com os schemas de saída (parse defensivo).
- **CI:** `turbo typecheck` quebra se API e web divergirem do contrato. A checagem de drift do `openapi.json` também.

## 12. Testes

- **Unitários (Vitest, API)** com repositórios em memória e fakes (`FakeDateProvider`, `FakeMailer`, `InMemoryDomainEvents`):
  - as transições válidas e inválidas da máquina de estados;
  - R1 a R12 (com destaque para: conflito de slot, cancelamento fora do prazo, transição inválida, role sem permissão);
  - `partySize` maior que a capacidade;
  - remoção de slot com reservas;
  - sobreposição de slot;
  - o evento `ReservationConfirmed` registrado e despachado;
  - a idempotência;
  - a rotação e o reuso de refresh token.
  
  Os nomes descrevem o comportamento ("não permite cancelar a menos de 4h do início").
- **Integração (Vitest e supertest, Postgres real):**
  - criação de reserva passando por controller, use case e repositório (o exigido pelo PDF);
  - confirmação concorrente (race condition);
  - exclusion constraint de slots;
  - 401, 403 e 422 com o formato padrão;
  - `Idempotency-Key`.
  
  Localmente usa o Postgres do docker-compose, num banco `apex_test`; no CI, um service container.
- **Web (Vitest e Testing Library):** componentes com lógica (`PeopleStepper`, filtros, `StatusBadge`, regras de visibilidade de ações por role e status) e o cliente de API (refresh e retry), com o fetch mockado.
- **Sem E2E**, conforme o PDF.

## 13. Infraestrutura, CI/CD e operação

- **Local:**
  - `docker compose up -d` sobe o Postgres 16;
  - `pnpm install`, depois `pnpm db:migrate` e `pnpm db:seed`, depois `pnpm dev` (API em :3333, web em :3000);
  - um `.env.example` por app;
  - o ambiente é validado com Zod no boot; se faltar variável, falha com mensagem clara.
- **CI (GitHub Actions)** em PRs e pushes na `main`:
  1. pnpm com cache;
  2. `turbo lint typecheck`;
  3. testes unitários;
  4. integração com service Postgres (`prisma migrate deploy` antes);
  5. checagem de drift do `openapi.json`;
  6. `turbo build`.
- **CD:**
  - **API no Render:** web service Node, com auto-deploy na opção "After CI checks pass". `prisma migrate deploy` roda no pre-deploy. Healthcheck em `/health`.
  - **Web na Vercel:** deploy por GitHub Action **depois** do CI verde na `main` (Vercel CLI com `VERCEL_TOKEN`; o usuário cadastra os secrets).
  - **Banco no Neon.**
  - **Planos gratuitos** (Render, Vercel, Neon, Brevo), confirmados pelo usuário, que cria as contas. O Claude guia a configuração. No Render gratuito a API dorme depois de 15 minutos sem uso (a primeira requisição leva cerca de 50s): isso é avisado no README, e o SSE reconecta com backoff.
  - Se o CI quebrar, nada sobe.
- **Logs:** `nestjs-pino` com `requestId` propagado do web para a API (header `x-request-id`).
- **Segurança extra:**
  - `helmet` na API;
  - CORS restrito à origem do web (necessário só para o SSE);
  - senhas com `bcrypt`;
  - segredos só por variável de ambiente.

## 14. Ordem de implementação (macro; o plano detalha)

1. **Fundação:** monorepo, tsconfig e lint, docker-compose, Prisma com schema e migrations (incluindo a SQL escrita à mão), env com Zod, `core/` (Entity, Either, DomainEvents), contracts.
2. **Domínio e aplicação de reservas e slots, test-first:** entidades, VOs, regras R1 a R12, use cases e repositórios em memória.
3. **Infra e HTTP:** repositórios Prisma e mappers, controllers (um por endpoint), presenters, pipe Zod, filtro de erros, Swagger, identity (login, refresh, guards), seed, testes de integração.
4. **Web, núcleo do PDF:** login, middleware e BFF, listagem, nova reserva, detalhe, erros e loading, cache.
5. **Extras de produto:** página pública e galeria, admin slots com painel, histórico na interface, capacidade na interface, sessão expirada.
6. **Tempo real e notificações:** SSE com ticket, e-mail com Brevo, webhook de revalidação.
7. **Curadoria e download das fotos** (com aprovação do usuário), `CREDITS.md`.
8. **CI/CD e deploy:** Actions, Render, Vercel e Neon.
9. **README final:** setup, variáveis, testes, decisões, trade-offs, "com mais tempo", credenciais e links do deploy.
10. **Google login** (último).

Commits pequenos em Conventional Commits a cada passo, nunca um commit gigante.

## 15. README (conteúdo exigido mais o nosso)

1. Visão geral e links (deploy, Swagger, protótipo).
2. Como rodar: com Docker e sem Docker (Postgres próprio).
3. Variáveis de ambiente (tabela).
4. Como rodar os testes.
5. Credenciais dos 3 roles.
6. Decisões técnicas, curtas e honestas:
   - Slot como recurso mais janela;
   - BFF com cookies httpOnly;
   - paginação por offset;
   - cache;
   - race condition em 3 camadas;
   - eventos em memória (e outbox como evolução);
   - capacidade com uso exclusivo;
   - endpoints extras e o porquê de cada um;
   - página pública sem dados pessoais.
7. Trade-offs assumidos.
8. O que faria com mais tempo:
   - outbox;
   - auto-conclusão por job;
   - override de cancelamento pelo ADMIN com auditoria;
   - E2E com Playwright;
   - multi-terminal;
   - CRUD de usuários.

## 16. O que fica a critério do builder

- Nomes exatos de arquivos, classes e colunas, desde que coerentes com este documento e com a estrutura do PDF.
- Mecanismo exato de dispatch dos eventos (registro próprio ou `@nestjs/event-emitter` atrás da interface) e de unidade de trabalho com o Prisma (`$transaction` interativo propagado via `AsyncLocalStorage` ou parâmetro explícito).
- Integração Zod 4 ↔ Swagger (`z.toJSONSchema` com decorators próprios, ou biblioteca compatível com Zod 4).
- Galeria como rota interceptada (modal) ou página. As duas atendem o protótipo.
- Primitivos de UI: Radix/shadcn ou implementação própria acessível.
- Formato do código `APX-XXXX` (alfabeto sem caracteres ambíguos).

## Apêndice A: requisitos do PDF (resumo fiel)

O PDF do teste não fica no repositório, por ser material do processo seletivo. Abaixo está o que ele exige, para o builder saber o que é **obrigatório** e o que é escolha nossa.

**Prazo:** o PDF fala em 2 a 3 dias. O usuário decidiu fazer **todo** o escopo deste documento; todas as fases da seção 14 são tarefas reais, não opcionais.

**Stack obrigatória:** NestJS, DDD, Prisma, Zod 4, Vitest e Next.js 15. Entrega num repositório Git com README de setup.

**Backend (obrigatório):**
- **Ciclo de vida:** PENDING → CONFIRMED → CHECKED_IN → COMPLETED; e CONFIRMED (ou PENDING) → CANCELLED.
- **Regras:**
  1. nada de duas reservas confirmadas no mesmo slot (data + hora + recurso);
  2. cancelar só com até 4h de antecedência;
  3. só AGENT e ADMIN confirmam e fazem check-in;
  4. COMPLETED e CANCELLED são imutáveis;
  5. confirmar dispara o Domain Event `ReservationConfirmed` (o handler pode só logar).
- **Entidades mínimas:** Reservation (AggregateRoot), Slot (recurso reservável: sala VIP, gate, hangar) e Passenger.
- **Estrutura de pastas:** a árvore da seção 3.
- **Padrões:**
  - entidades ricas;
  - use cases sem acoplamento ao framework;
  - repositórios como abstrações;
  - retorno funcional com `Either`;
  - Swagger;
  - controllers finos;
  - um controller por endpoint;
  - presenters.
- **Autenticação:** JWT (access token) com `userId` e `role`; guards por role (ADMIN, AGENT, VIEWER); endpoints de reserva protegidos.
- **Endpoints mínimos:**
  - POST `/reservations`;
  - GET `/reservations` (filtros status, data, slotId);
  - GET `/reservations/:id`;
  - PATCH `/:id/confirm`;
  - PATCH `/:id/checkin`;
  - DELETE `/:id` (cancela).
- **Banco:** Prisma com SQLite ou PostgreSQL. O schema deve ser coerente com o domínio. Seed com dados suficientes.
- **Validação:** Zod 4 em todos os DTOs (body e query). Erros padronizados com campo e mensagem.
- **Testes:**
  - unitários dos use cases e regras, cobrindo os casos críticos: conflito de slot, cancelamento fora do prazo, transição inválida e role sem permissão;
  - ao menos um teste de integração de criação de reserva passando por controller, use case e repositório;
  - tudo com Vitest.

**Frontend (obrigatório):**
- **Rotas obrigatórias:**
  - `/login` (e-mail e senha; salva o token; redireciona para `/reservations`; justificar a abordagem no README);
  - `/reservations` (lista; filtro por status e data; badges; paginação ou scroll infinito justificado; Server Components onde fizer sentido);
  - `/reservations/new` (formulário; select de slot vindo do backend; Zod 4 no client; erro da API claro);
  - `/reservations/[id]` (todos os dados; ações por status e role; VIEWER só leitura; confirmação antes de cancelar).
- **Requisitos técnicos:** App Router; middleware protegendo `/reservations/*`; loading e erros de rede; Tailwind basta.

**Não precisa:** e-mail real, upload, dashboard, deploy, i18n e E2E. Nós fazemos e-mail e deploy como extras; o resto fica fora.

**Critérios de avaliação:**
- **Backend:** modelagem de domínio, separação de camadas, segurança, testes, validação e erros, qualidade geral.
- **Frontend:** App Router (Server ou Client bem decidido), UX mínima funcional, integração com a API (autenticação, headers, retry ou fallback), qualidade de código.
- **Geral:** README, histórico do Git (não pode ser um único commit gigante), pragmatismo.

**Pontos que diferenciam:**
- Domain Events com handler real;
- erros de domínio tipados;
- presenters separados de mappers;
- testes com nomes descritivos;
- tratamento explícito da race condition no conflito de slot;
- uso inteligente de `cache()`, `revalidatePath` e `revalidateTag`;
- DTO de entrada separado do modelo de domínio.

**README exigido:**
- como rodar;
- variáveis de ambiente;
- como testar;
- decisões técnicas;
- o que faria com mais tempo;
- credenciais de exemplo dos 3 roles.
