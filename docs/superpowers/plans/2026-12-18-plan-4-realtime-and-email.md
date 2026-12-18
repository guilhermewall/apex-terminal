# Plano 4: tempo real (SSE), e-mail com Brevo e webhook de revalidação, plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development ou superpowers:executing-plans para implementar este plano tarefa a tarefa. Os passos usam checkbox (`- [ ]`) para acompanhamento.

**Objetivo:** o item 6 da ordem de implementação da spec (§14):
- telas autenticadas que se atualizam sozinhas quando outra pessoa muda uma reserva ou um slot (SSE com ticket);
- e-mail real de confirmação e cancelamento pela Brevo, atrás da porta `Mailer`;
- a API invalida o cache público do Next quando algo muda (webhook `/api/revalidate`).

**Arquitetura:**
- **Eventos → handlers pós-commit.** Os eventos de domínio que já existem (`reservation.*`, `slot.created`, `slot.removed`) ganham dois handlers pós-commit: `PublishRealtimeEventHandler` (publica no hub SSE) e `RevalidateWebCacheHandler` (chama o webhook do web). O e-mail já tem handler (`SendReservationEmailHandler`); muda só o adaptador.
- **I/O de rede fora do caminho da resposta.** E-mail e webhook não podem atrasar a resposta HTTP da reserva: os handlers entregam o trabalho a uma porta `BackgroundJobs` (core), que roda o trabalho destacado, registra falha em log e permite `drain()` em testes e no shutdown.
- **SSE com ticket.** O navegador nunca recebe o access token. O web pede um ticket de uso único (30 s) por uma rota do BFF, e o navegador abre `EventSource` direto na API (`GET /events/stream?ticket=`), sem passar pela Vercel (spec §5). O payload dos eventos não tem dado pessoal: só tipo, ids e hora. O cliente reage com `router.refresh()`, e os dados vêm pelo caminho autenticado de sempre.
- **Ticket por Route Handler, não Server Action** (Ruling R1 abaixo): mesmo padrão das mutações do admin no Plano 3 (`/api/admin/...`, checagem de mesma origem).

**Stack:** a mesma dos Planos 1 a 3. **Nenhuma dependência nova**: SSE com a resposta crua do Express, Brevo com `fetch` nativo (Node 22), `EventSource` nativo no navegador.

**Spec:** `docs/superpowers/specs/2026-12-17-apex-terminal-design.md`. Leia §5 (diagrama), §6.4 (eventos e handlers), §6.5 (portas), §8.2 (`/events/ticket`, `/events/stream`), §9 (SSE e e-mail), §10.4 (cache), §13 (CORS, helmet).

**Fonte de verdade visual:** só o indicador da faixa da listagem tem protótipo: `Reservations.dc.html:49` ("Atualizando ao vivo, última às 14:52") e `MobileList.dc.html:27` ("Ao vivo"). Detalhe e admin não mostram indicador: lá o `LiveUpdates` é invisível.

**Sequência de planos:** 1 API (feito), 2 web núcleo (feito), 3 página pública e admin (feito), **4 este**, 5 fotos, CI/CD, deploy e README final, 6 Google login.

## Restrições globais

Valem todas as dos Planos 1 a 3, em especial:
- estrutura DDD do PDF; use cases e handlers de `application/` não importam Nest, Prisma, `fetch` nem `process.env`: falam com portas (abstract classes);
- use cases retornam `Either`; erros de domínio com `code` do catálogo de `packages/contracts`;
- toda entrada e saída HTTP nova tem schema Zod 4 em `packages/contracts` e entra no `openapi.json` (`pnpm --filter @apex/api openapi:export` sem diferença no fim de cada tarefa de API);
- tokens só em cookies httpOnly; nenhuma variável `NEXT_PUBLIC_*`;
- **nenhum dado pessoal em log nem em evento SSE**: e-mail sempre por `maskEmail`, nunca corpo de e-mail, nunca nome ou documento de passageiro;
- textos em pt-BR; Conventional Commits com o porquê no corpo e `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`;
- **nada de passo a passo de hospedagem** (Render, Vercel, Neon, conta Brevo) no repositório; variáveis de ambiente são documentadas como já são hoje (o que é e como obter).

Valores fixos deste plano:

| O quê | Valor |
|---|---|
| Validade do ticket | 30 s, uso único |
| Heartbeat do stream | comentário SSE `: ping` a cada 25 s |
| Vida máxima de um stream | `ACCESS_TOKEN_TTL_SECONDS` (900 s padrão); ao fim, `event: expired` e fecha |
| Streams simultâneos por usuário | 5; o 6º recebe 429 com o formato padrão de erro |
| `retry:` enviado no início do stream | 3000 ms |
| Backoff do cliente | 1 s, 2 s, 4 s, 8 s, 16 s, 30 s (teto), com ±20% de jitter |
| Agrupamento de eventos no cliente | uma `router.refresh()` por janela de 500 ms |
| Timeout da Brevo | 8 s |
| Timeout do webhook de revalidação | 3 s |
| Header do webhook | `x-apex-revalidate-secret` |
| Tags que o webhook aceita | `slots`, `resources` (lista fechada) |

## Rulings do plano

- **R1: ticket por Route Handler.** A spec (§9) diz "pede o ticket via Server Action". O Plano 3 mostrou que Server Actions disparadas fora de um formulário, junto com navegações RSC, travam de forma intermitente no build de produção (React 19.2), e trocou as mutações do admin por rotas do BFF (R14, aprovado). O ticket segue o mesmo padrão: `POST /api/realtime/ticket`. Custo se estiver errado: nenhum funcional; o README registra o desvio.
- **R2: o webhook só invalida `slots` (e aceita `resources`).** A spec cita as tags `slots` e `reservations`, mas as leituras autenticadas de reservas são `no-store` (Plano 2), então não há cache de `reservations` para invalidar; quem atualiza essas telas é o SSE. Custo se estiver errado: nenhum.
- **R3: estados degradados do indicador** (o protótipo só mostra o estado ao vivo). Desktop / mobile:
  - ao vivo: "Atualizando ao vivo, última às 14:52" / "Ao vivo" (literais do protótipo);
  - reconectando: "Reconectando, última às 14:52" / "Reconectando", ponto âmbar (token do status pendente);
  - sem conexão (sessão encerrada ou navegador sem `EventSource`): "Atualizado às 14:52" / "Atualizado às 14:52", sem ponto verde (o texto honesto de hoje).
  Custo se estiver errado: troca de texto.

## Foco de revisão

1. **Evento chega enquanto a pessoa digita.** Um agente preenche o formulário de novo slot no admin, ou está com o diálogo de cancelamento aberto no detalhe, e chega um evento de outra pessoa. A `router.refresh()` remontaria a região e apagaria o que foi digitado. Esperado: o refresh fica adiado enquanto o foco está num campo editável dentro de `main` ou há um diálogo aberto (`[role="dialog"][data-state="open"]`), e roda uma vez quando a pessoa sai do campo ou fecha o diálogo. Teste na Tarefa 6.
2. **API dormindo ou fora do ar** (Render gratuito dorme depois de 15 min). Esperado: a página continua usável, o indicador diz "Reconectando", as tentativas seguem o backoff com teto de 30 s (sem rajada de pedidos de ticket), nenhum erro sem tratamento no console. Teste com timers falsos na Tarefa 6.
3. **Ticket reutilizado, vencido ou inventado.** Esperado: 401 no formato padrão e nenhum stream aberto; o mesmo ticket não abre dois streams. Um usuário que saiu continua recebendo eventos no máximo até a vida máxima do stream. Testes nas Tarefas 1 e 2.
4. **Rajada de eventos.** Confirmar uma reserva com 3 pedidos em conflito gera 4 eventos. Esperado: uma só `router.refresh()` no cliente; a API não chama o webhook 4 vezes na mesma rajada (agrupamento de 250 ms no adaptador). Testes nas Tarefas 3 e 6.
5. **Brevo lenta, fora do ar ou com chave inválida.** Esperado: a reserva é confirmada e a resposta HTTP não espera o e-mail; sai uma linha de log com status e destinatário mascarado, sem corpo. Testes nas Tarefas 3 e 4.

---

### Tarefa 1: ticket de tempo real (API)

**Arquivos:**
- Criar: `packages/contracts/src/realtime.ts` (e exportar no índice)
- Criar: `apps/api/src/modules/identity/domain/user/application/use-cases/issue-realtime-ticket.use-case.ts` (+ spec)
- Criar: `apps/api/src/modules/identity/domain/user/application/repositories/realtime-tickets.store.ts` (porta)
- Criar: `apps/api/src/modules/identity/infra/realtime/in-memory-realtime-tickets.store.ts` (+ spec)
- Criar: `apps/api/src/modules/identity/interfaces/http/controllers/issue-realtime-ticket.controller.ts`
- Teste: `apps/api/test/integration/realtime-ticket.e2e-spec.ts` (siga o padrão dos e2e existentes)

**Interfaces:**
- Produz (contracts): `realtimeTicketResponseSchema = z.object({ ticket: z.string(), expiresAt: z.iso.datetime() })` e o tipo `RealtimeTicketResponse`.
- Produz (porta): `abstract class RealtimeTicketsStore { issue(user: { id: string; role: Role }, expiresAt: Date): Promise<string>; consume(ticket: string, now: Date): Promise<{ id: string; role: Role } | null> }`. `consume` remove o ticket sempre (uso único) e devolve `null` se não existe ou venceu.
- Produz (use case): `IssueRealtimeTicket.execute({ userId, role }): Promise<Either<never, { ticket: string; expiresAt: Date }>>`, com `DateProvider` injetado e validade de 30 s.
- Produz (HTTP): `POST /events/ticket`, autenticado (qualquer papel), 201 com `RealtimeTicketResponse`.

- [ ] **Passo 1:** spec do store em memória: ticket emitido é consumido uma vez (segunda vez `null`); ticket vencido (`now` > `expiresAt`) dá `null`; ticket desconhecido dá `null`; o ticket tem pelo menos 32 bytes aleatórios em base64url (`randomBytes`); tickets vencidos são limpos no `issue` seguinte (o mapa não cresce sem limite). Rode e veja falhar.
- [ ] **Passo 2:** implemente o store (um `Map`, sem timers). Rode e veja passar.
- [ ] **Passo 3:** spec do use case com `FakeDateProvider` e o store em memória: `expiresAt` é `now + 30 s`. Implemente. Passe.
- [ ] **Passo 4:** e2e: sem token → 401; com token de VIEWER → 201 e o corpo valida contra `realtimeTicketResponseSchema`. Implemente o controller (um por endpoint, presenter igual aos outros) e registre o provider no módulo de identity. Passe.
- [ ] **Passo 5:** `openapi:export`, `pnpm --filter @apex/api test`, `test:e2e`, `lint`, `typecheck`. Commit: `feat(api): one-time realtime ticket`.

### Tarefa 2: stream SSE (API)

**Arquivos:**
- Criar: `apps/api/src/modules/realtime/domain/realtime-publisher.ts` (porta)
- Criar: `apps/api/src/modules/realtime/infra/in-memory-realtime-hub.ts` (+ spec)
- Criar: `apps/api/src/modules/realtime/interfaces/http/event-stream.controller.ts`
- Criar: `apps/api/src/modules/realtime/realtime.module.ts` (importado no `AppModule`)
- Modificar: `packages/contracts/src/realtime.ts`
- Teste: `apps/api/test/integration/realtime-stream.e2e-spec.ts`

**Interfaces:**
- Consome: `RealtimeTicketsStore.consume` (Tarefa 1).
- Produz (contracts): `realtimeEventSchema = z.object({ type: z.enum(['reservation.created','reservation.confirmed','reservation.checked_in','reservation.completed','reservation.cancelled','slot.created','slot.removed']), slotId: z.uuid(), reservationId: z.uuid().nullable(), occurredAt: z.iso.datetime() })` e o tipo `RealtimeEvent`. Nada mais no payload.
- Produz (porta): `abstract class RealtimePublisher { publish(event: RealtimeEvent): void }`.
- Produz (infra): `InMemoryRealtimeHub extends RealtimePublisher` com `subscribe(userId: string, listener: (e: RealtimeEvent) => void): (() => void) | null`. Devolve `null` quando o usuário já tem 5 inscrições.

O controller usa a resposta crua do Express (`@Res()`), para controlar headers, comentários e fechamento:
- `@Public()` (a autenticação é o ticket) e fora do throttler de login;
- ticket ausente, vencido ou já usado → 401 com o formato padrão de erro (`UNAUTHENTICATED`);
- limite de streams → 429 com o formato padrão (código novo no catálogo de `packages/contracts/src/error-codes.ts`: `TOO_MANY_STREAMS`, mensagem "Muitas abas abertas com atualização ao vivo. Feche alguma e tente de novo.");
- headers: `content-type: text/event-stream`, `cache-control: no-cache, no-transform`, `connection: keep-alive`, `x-accel-buffering: no`;
- primeira escrita: `retry: 3000`; cada evento: `data: <json>\n\n`; heartbeat `: ping\n\n` a cada 25 s; na vida máxima, `event: expired\ndata: {}\n\n` e `res.end()`;
- no `close` da requisição: cancela a inscrição e os timers (nenhum timer sobra).

- [ ] **Passo 1:** spec do hub: publica para todos os inscritos; a função devolvida cancela; o 6º `subscribe` do mesmo usuário dá `null` e o de outro usuário não; um listener que lança não impede os outros. Falhe, implemente, passe.
- [ ] **Passo 2:** e2e (servidor real com `app.listen(0)` e `http.get`, lendo os chunks): sem ticket → 401 JSON; ticket válido → 200 `text/event-stream` com `retry: 3000`; reusar o mesmo ticket → 401; com o stream aberto, criar um slot como ADMIN pela API faz chegar `data:` com `type: "slot.created"` e um `slotId` igual ao criado (depende da Tarefa 3: escreva este caso agora com `it.todo` e ative-o na Tarefa 3). Heartbeat e vida máxima testados com timers falsos num teste de unidade do controller. Falhe, implemente, passe.
- [ ] **Passo 3:** confirme que o CORS global (`CORS_ORIGIN`) responde ao `GET /events/stream` com `access-control-allow-origin` (teste e2e com header `Origin`). Passe.
- [ ] **Passo 4:** `openapi:export` (o endpoint aparece documentado como `text/event-stream`), testes, lint, typecheck. Commit: `feat(api): SSE event stream with ticket auth`.

### Tarefa 3: handlers de tempo real e de revalidação; trabalho em segundo plano (API)

**Arquivos:**
- Criar: `apps/api/src/core/events/background-jobs.ts` (porta) e `apps/api/src/infra/events/detached-background-jobs.ts` (+ spec)
- Criar: `apps/api/src/core/events/publish-realtime-event.handler.ts` e `revalidate-web-cache.handler.ts` (+ specs); eles servem aos dois módulos, por isso ficam no core e não em `reservations/`
- Criar: porta `WebCacheRevalidator` em `apps/api/src/core/events/web-cache-revalidator.ts`; adaptador `apps/api/src/infra/events/http-web-cache-revalidator.ts` (+ spec)
- Modificar: `register-reservation-handlers.ts` e `ReservationEventSubscribers` (o e-mail passa a rodar em `BackgroundJobs`); criar `apps/api/src/modules/slots/infra/events/slot-event-subscribers.ts`
- Modificar: o e2e `it.todo` da Tarefa 2

**Interfaces:**
- Produz: `abstract class BackgroundJobs { run(label: string, job: () => Promise<void>): void; drain(): Promise<void> }`. O adaptador não espera o job, registra falha com `label` (sem dado pessoal) e guarda as promessas pendentes para o `drain()`, chamado no `onApplicationShutdown` e nos testes.
- Produz: `abstract class WebCacheRevalidator { revalidate(tags: ('slots' | 'resources')[]): Promise<void> }`. O adaptador HTTP faz `POST {WEB_URL}/api/revalidate` com `x-apex-revalidate-secret: REVALIDATE_SECRET`, corpo `{ "tags": [...] }`, timeout de 3 s (`AbortSignal.timeout`), e agrupa chamadas feitas em 250 ms numa só (união das tags). Resposta diferente de 2xx vira erro com o status.
- Produz: `PublishRealtimeEventHandler(publisher)` mapeia cada evento para `RealtimeEvent` (`reservationId: null` nos eventos de slot). `RevalidateWebCacheHandler(revalidator, jobs)` chama `jobs.run('revalidate-web-cache', () => revalidator.revalidate(['slots']))`.
- Registro pós-commit: os dois handlers em todos os `reservation.*`, `slot.created` e `slot.removed`. O e-mail continua só em `reservation.confirmed` e `reservation.cancelled`, agora via `jobs.run('send-reservation-email', ...)`.

- [ ] **Passo 1:** specs (falhando primeiro): mapeamento de cada um dos 7 eventos para `RealtimeEvent`, que valida contra `realtimeEventSchema` e não contém chave além das 4; o handler de revalidação não espera o revalidador (um revalidador que nunca resolve não trava o `handle`); `DetachedBackgroundJobs` registra falha e `drain()` espera os pendentes; o adaptador HTTP agrupa 4 chamadas em 250 ms numa só requisição, manda o header e o corpo exatos, e um timeout vira erro (`fetch` mockado).
- [ ] **Passo 2:** implemente e ligue os módulos (o `RealtimeModule` exporta o `RealtimePublisher`; as portas novas são providers globais no `EventsModule`). Em teste e e2e, `WebCacheRevalidator` é um fake que guarda as chamadas. Passe.
- [ ] **Passo 3:** ative o e2e da Tarefa 2 e acrescente: confirmar uma reserva com pedidos em conflito faz chegar um evento por reserva tocada; a resposta do `PATCH .../confirm` não espera um mailer lento (fake que demora 5 s: a resposta volta em menos de 1 s, e o `drain()` depois confirma o envio).
- [ ] **Passo 4:** testes, e2e, lint, typecheck, `openapi:export` sem diferença. Commits: `feat(api): background jobs for post-commit I/O` e `feat(api): realtime and web cache revalidation handlers`.

### Tarefa 4: `BrevoMailer` (API)

**Arquivos:**
- Criar: `apps/api/src/modules/notifications/infra/brevo-mailer.ts` (+ spec)
- Modificar: `notifications.module.ts` (escolha por `MAIL_PROVIDER`), `mailer.ts` (comentário), `infra/env/env.schema.ts` (+ spec), `apps/api/.env.example`

**Interfaces:**
- Consome: `Mailer`, `MailMessage`, `maskEmail` (já existem).
- Produz: `BrevoMailer extends Mailer`. `send` faz `POST https://api.brevo.com/v3/smtp/email` com headers `api-key: BREVO_API_KEY`, `content-type: application/json`, `accept: application/json` e corpo `{ sender: { name: MAIL_FROM_NAME, email: MAIL_FROM }, to: [{ email }], subject, htmlContent, textContent }`, timeout de 8 s. 2xx → loga `{ to: maskEmail(to), subject, messageId }`. Erro → lança `Error` com o status e o `code` da Brevo, sem corpo do e-mail nem destinatário completo.
- Env nova: `MAIL_FROM_NAME`, padrão `Apex Terminal`.

- [ ] **Passo 1:** specs com `fetch` mockado (falhando primeiro): URL, método, headers e corpo exatos; 201 com `messageId` loga destinatário mascarado; 401 da Brevo lança erro com `401` e sem o endereço; timeout lança; nenhuma chamada loga `htmlContent`. Env: `MAIL_FROM_NAME` com padrão; `MAIL_PROVIDER=brevo` sem chave continua falhando (já existe).
- [ ] **Passo 2:** implemente; o módulo usa factory: `brevo` → `BrevoMailer`, `console` → `ConsoleMailer`. Confira que os modelos de e-mail existentes (`reservation-email.templates.ts`) estão em pt-BR e não incluem o documento do passageiro. Passe.
- [ ] **Passo 3:** testes, lint, typecheck. Commit: `feat(api): Brevo mailer behind the Mailer port`.

### Tarefa 5: webhook de revalidação (web)

**Arquivos:**
- Criar: `apps/web/src/app/api/revalidate/route.ts` (+ spec)
- Modificar: `apps/web/src/env.ts` (+ spec), `apps/web/.env.example`, `scripts/setup-env.mjs` (copia `REVALIDATE_SECRET` da API, como já faz com `JWT_SECRET`)

**Interfaces:**
- Produz: `POST /api/revalidate`. Secret ausente ou errado → 401 `{ ok: false }`; corpo inválido (tag fora de `slots`/`resources`, lista vazia, mais de 2) → 400; sucesso → `revalidateTag` de cada tag e 200 `{ ok: true, revalidated: [...] }`. Comparação do segredo em tempo constante (`timingSafeEqual` sobre o SHA-256 dos dois valores). `cache-control: no-store`. Sem checagem de mesma origem: quem chama é a API, e o segredo é a autenticação.
- Env nova no web: `REVALIDATE_SECRET`, com as mesmas regras da API (mín. 16, recusa o placeholder).

- [ ] **Passo 1:** spec da rota (falhando primeiro), com `revalidateTag` mockado: os três casos de status, a lista fechada de tags, o header exato `x-apex-revalidate-secret`, e que o middleware não intercepta `/api/revalidate` (o matcher não a cobre).
- [ ] **Passo 2:** implemente a rota e a env; atualize o `setup-env`. Passe.
- [ ] **Passo 3:** `pnpm --filter @apex/web test lint typecheck build`. Commit: `feat(web): secret-protected cache revalidation webhook`.

### Tarefa 6: `LiveUpdates` e indicador ao vivo (web)

**Arquivos:**
- Criar: `apps/web/src/app/api/realtime/ticket/route.ts` (+ spec)
- Criar: `apps/web/src/components/realtime/live-updates.tsx` (+ spec) e `apps/web/src/components/realtime/use-live-connection.ts` (+ spec)
- Modificar: `apps/web/src/components/reservations/list/live-status.tsx` (+ spec), `app/(app)/reservations/page.tsx`, `app/(app)/reservations/[id]/page.tsx`, `app/(app)/admin/slots/page.tsx`, `apps/web/src/middleware.ts` (matcher inclui `/api/realtime/:path*`), `apps/web/src/env.ts` e `.env.example` (`API_PUBLIC_URL`)

**Interfaces:**
- Consome: `POST /events/ticket`, `GET /events/stream` (Tarefas 1 e 2), `realtimeEventSchema`, `isSameOrigin` e o padrão de rota de `lib/admin/mutation-route.ts`.
- Produz (rota): `POST /api/realtime/ticket`, mesma origem obrigatória (senão 403), sessão obrigatória (senão 401 `{ ok: false }`), chama a API com `privateNoStore()` e devolve `{ ok: true, streamUrl: "<API_PUBLIC_URL>/events/stream?ticket=<ticket>" }`.
- Env nova no web: `API_PUBLIC_URL`, a URL da API que o **navegador** usa para o SSE; padrão: o valor de `API_URL`. Nunca vai para o cliente fora da resposta dessa rota.
- Produz (hook): `useLiveConnection(onEvent: (e: RealtimeEvent) => void): 'connecting' | 'live' | 'reconnecting' | 'offline'`. Estados:
  - pede ticket → abre `EventSource` → `live` no `open`;
  - `error` do `EventSource` ou `event: expired` → fecha, novo ticket com o backoff da tabela (o `expired` reconecta sem espera);
  - rota de ticket responde 401 → `offline` e para;
  - sem `EventSource` no navegador → `offline`;
  - depois de qualquer reconexão bem-sucedida, chama `onEvent` uma vez com um evento sintético de "ressincronizar", porque eventos podem ter sido perdidos;
  - ao voltar para a aba (`visibilitychange` → visível) em `reconnecting`, tenta na hora;
  - no unmount, fecha tudo (nenhum timer sobra).
- Produz (componente): `<LiveUpdates match={{ reservationId }} | "all" indicator?={{ at: string; compact?: boolean }} />`. Filtra eventos pelo `match`, agrupa num refresh por 500 ms, adia o refresh conforme o item 1 do Foco de revisão e, com `indicator`, renderiza o `LiveStatus` no estado atual (textos do R3). Sem `indicator`, não renderiza nada visível.
- Uso: listagem com `indicator` na faixa (desktop e mobile, no lugar do `LiveStatus` atual, fora do `Suspense` com `key`, para a conexão sobreviver às navegações); detalhe com `match={{ reservationId }}` e sem indicador; admin de slots com `"all"` e sem indicador.

- [ ] **Passo 1:** spec da rota de ticket (falhando primeiro): 403 sem mesma origem, 401 sem sessão, 200 com a `streamUrl` montada a partir de `API_PUBLIC_URL`, `no-store`.
- [ ] **Passo 2:** spec do hook com `EventSource` falso e timers falsos: sequência de estados; backoff 1, 2, 4, 8, 16, 30, 30 s (com jitter limitado a ±20%); `expired` reconecta sem espera; 401 no ticket → `offline` sem novas tentativas; ressincronização depois da reconexão; volta à aba tenta na hora; unmount limpa timers e fecha o `EventSource`.
- [ ] **Passo 3:** spec do componente: 4 eventos em 100 ms → uma `router.refresh()`; evento de outra reserva com `match={{ reservationId }}` → nenhum refresh; foco num `input` dentro de `main` → refresh adiado até o `focusout`; diálogo aberto → adiado até fechar; textos exatos dos três estados do indicador (R3), desktop e compacto, e o `aria-live="polite"` só no texto do indicador.
- [ ] **Passo 4:** implemente, ligue nas três páginas, atualize o comentário do `LiveStatus` (o "ao vivo" voltou) e o matcher do middleware. Passe.
- [ ] **Passo 5:** `pnpm turbo lint typecheck test build`. Commit(s): `feat(web): realtime ticket route`, `feat(web): live updates on list, detail and admin`.

### Tarefa 7: documentação e verificação

**Arquivos:** `README.md` e os comentários que ainda falam de "Plano 4".

- [ ] **Passo 1:** busque `Plano 4` em `apps/` e atualize os comentários.
- [ ] **Passo 2:** README:
  - "Decisões e desvios": tempo real (ticket de uso único, por que o navegador fala direto com a API, vida máxima do stream, payload sem dado pessoal, refresh adiado durante a digitação, uma instância só porque o hub e os tickets vivem em memória; com mais tempo, Redis pub/sub); R1 (ticket por rota do BFF); R2 (só a tag `slots`); trabalho pós-commit fora do caminho da resposta (e o outbox que já está em "Com mais tempo");
  - e-mail: `MAIL_PROVIDER=console` é o padrão; com `brevo`, o remetente (`MAIL_FROM`) precisa estar verificado na conta; falha só gera log;
  - tabela de variáveis: `MAIL_FROM_NAME` (API), `REVALIDATE_SECRET` e `API_PUBLIC_URL` (web);
  - endpoints além do PDF: `POST /events/ticket`, `GET /events/stream`.
- [ ] **Passo 3:** `pnpm turbo lint typecheck test build`, `pnpm --filter @apex/api test:e2e`, `pnpm format:check`, `openapi:export` sem diferença. Commit: `docs: realtime, e-mail and cache revalidation in the README`.

## Fim do Plano 4: critério de pronto

- Tudo verde: `pnpm turbo lint typecheck test build`, `pnpm --filter @apex/api test:e2e`, `format:check`, OpenAPI sem diferença além das Tarefas 1 e 2.
- No build de produção, com API e web rodando contra o seed, duas abas com sessões diferentes:
  - a aba A (agente) confirma uma reserva; a listagem da aba B (admin) mostra a mudança em até 2 s, sem recarregar, e o indicador diz "Atualizando ao vivo, última às …";
  - o admin com o formulário de novo slot preenchido não perde o que digitou quando chega um evento;
  - derrubar a API: o indicador vai para "Reconectando" e a página continua navegável; subir a API: volta para "ao vivo" sozinho e os dados são ressincronizados;
  - a página pública `/` mostra um horário recém-criado pelo admin sem esperar os 60 s do cache (webhook);
  - o log da API mostra o e-mail de confirmação (Console) com destinatário mascarado, e a resposta do confirmar não espera o e-mail;
  - dez trocas seguidas de filtro na listagem com o SSE ligado, sem travar (contorno de navegação do Plano 2 intacto).
- O envio real pela Brevo **não** é testado aqui: depende da conta e do remetente verificado, que o usuário configura no Plano 5.
