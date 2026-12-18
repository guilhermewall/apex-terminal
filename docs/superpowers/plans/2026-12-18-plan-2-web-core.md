# Plano 2: Web núcleo do PDF, plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development ou superpowers:executing-plans para implementar este plano tarefa a tarefa. Os passos usam checkbox (`- [ ]`) para acompanhamento.

**Objetivo:** `apps/web` em Next.js 15 entregando o núcleo do PDF, fiel ao protótipo aprovado em desktop e mobile:
- login com BFF e cookies httpOnly, e middleware com refresh proativo;
- listagem de reservas;
- nova reserva, com capacidade e pessoas;
- detalhe com histórico e ações por papel;
- páginas de erro, loading e sessão expirada;
- cache e revalidação.

**Arquitetura:**
- O navegador só fala com o Next.
- Server Components buscam dados com um cliente de API do servidor (Bearer lido do cookie). Server Actions fazem as mutações e revalidam.
- O middleware verifica o JWT com `jose` e é o único ponto de refresh proativo.
- Client Components só onde há interação.
- Os schemas de `@apex/contracts` validam no client e fazem o parse defensivo das respostas da API.

**Stack:**
- Next.js 15 (App Router; **não** 16) e React 19, TypeScript strict;
- Tailwind CSS v4 com tokens em `@theme`, fonte Geist e Geist Mono via `next/font/google`;
- `@radix-ui/react-dialog` (diálogo de cancelamento e folha no mobile), `lucide-react`, `jose`, Zod 4;
- Vitest 3, `@testing-library/react`, jsdom.

**Spec:** `docs/superpowers/specs/2026-12-17-apex-terminal-design.md`. Leia as seções 4, 9 (capacidade), 10 e 11 antes de começar.

**Fonte de verdade visual:**
- `docs/design/design-tokens.md` (tokens, componentes, v3 a v3.3);
- **as telas do protótipo aprovado, copiadas em `docs/design/prototype/*.dc.html`**. Cada tarefa de UI cita a tela. O HTML ali é a referência de marcação, espaçamentos, cores, textos e estados. Os blocos `<sc-if>` e o `<script type="text/x-dc">` mostram as variantes, os "tweaks" e os dados de exemplo.
- **Canvas renderizado:** https://claude.ai/artifact/WCzKYwyTZhW7pGTy5UxzLA. O controlador compara as telas no navegador.

**Sequência de planos:**
1. API (concluído).
2. Este plano.
3. Página pública e galeria, admin slots com painel contextual.
4. SSE com ticket, `BrevoMailer`, webhook de revalidação.
5. Fotos, CI/CD, deploy e README final.
6. Google login.

Mudança de escopo em relação à seção 14 da spec: histórico na interface, capacidade e pessoas, e sessão expirada vêm **para este plano**, porque fazem parte das telas que ele constrói (Detalhe, Nova reserva, Listagem e Login). Deixá-los para o Plano 3 obrigaria a reabrir as mesmas telas. O Plano 3 fica com a página pública, a galeria e o admin de slots.

## Restrições globais

- **Next.js 15.x** (fixar `next@^15`), App Router. Nada do Pages Router. Nas APIs do Next 15, `cookies()`, `headers()`, `params` e `searchParams` são **assíncronos**.
- **Server Component por padrão.** `"use client"` só nos componentes interativos listados em cada tarefa. Nenhuma página inteira é Client Component.
- **Tokens nunca chegam ao JavaScript do navegador:**
  - cookies `apex_at` e `apex_rt` com `httpOnly`, `sameSite: 'lax'` e `path: '/'`;
  - `secure` quando `NODE_ENV === 'production'`;
  - nenhum token em props de Client Component, `localStorage` ou URL.
- **Variáveis de ambiente do servidor** (validadas com Zod no boot, com erro legível listando todas as chaves ruins, como na API):
  - `API_URL`;
  - `JWT_SECRET`: igual ao da API;
  - `BFF_SHARED_SECRET`: igual ao da API;
  - `WEB_URL`.

  Nada de `NEXT_PUBLIC_` neste plano.
- **Toda chamada do Next à API** leva:
  - `x-apex-bff-secret` e `x-apex-client-ip` (o IP real do cliente vindo de `x-forwarded-for` ou `x-real-ip` da requisição);
  - `x-request-id`;
  - `Authorization: Bearer` quando houver sessão.
- **Contratos:** a entrada é validada no client com os schemas de `@apex/contracts`, e as respostas da API passam pelo parse dos schemas de saída. Tipos inferidos de `contracts`; nada de redeclarar shapes. `z.config(z.locales.pt())` é aplicado uma vez no web, para que mensagens não customizadas também saiam em pt-BR.
- **Fuso:** tudo é exibido em `America/Sao_Paulo` com `Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' })`, e o filtro de data é o dia local de São Paulo. Nunca use o fuso da máquina.
- **Textos de interface em pt-BR,** idênticos aos do protótipo quando ele os define. Identificadores no código em inglês.
- **Fidelidade:** cores, raios, sombras, tipografia e espaçamentos vêm de `design-tokens.md` e da tela citada.
  - Cores só via tokens do `@theme`; nada de hex solto nos componentes, exceto dentro de `globals.css`.
  - O latão `#C9A56A` é só acento.
  - Alvos de toque de pelo menos 44px, foco visível (outline latão de 2px, offset 2px, como no protótipo), contraste AA e `prefers-reduced-motion` respeitado.
- **Testes:** Vitest com Testing Library para componentes com lógica, funções puras e o cliente de API e o middleware com fetch mockado. Nada de E2E (o PDF dispensa).
- **Commits:** Conventional Commits, pequenos, com o porquê no corpo, terminando com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Portas locais:** web em `3000`, API em `3333`.

## Foco de revisão

1. **Token expirado no meio da navegação.** O middleware faz o refresh e o **mesmo** request já chega ao Server Component com o access token novo. Isso exige reescrever o cookie também nos headers da requisição repassada (`NextResponse.next({ request: { headers } })`), não só em `Set-Cookie` da resposta. Teste na Tarefa 6.
2. **Dois requests paralelos com o mesmo refresh token** (prefetch e navegação). O segundo recebe 401 `REFRESH_TOKEN_ROTATED`, e o middleware **não** desloga: segue com o access token que já tiver ou redireciona para a mesma URL e usa os cookies novos. Teste na Tarefa 6.
3. **Dia em São Paulo perto da meia-noite UTC.** Um slot às 22:30 de Brasília aparece em "hoje" e com 22:30, não 01:30 do dia seguinte. Teste na Tarefa 3.
4. **Duplo clique em "Criar reserva".** Cria uma reserva só: a mesma `Idempotency-Key` por montagem do formulário e o botão desabilitado durante o envio. Teste na Tarefa 9.
5. **VIEWER e ações proibidas.** O VIEWER não vê "Nova reserva" nem botões de ação. Se forçar a URL `/reservations/new`, recebe a página 403, e uma Server Action chamada à força devolve o erro 403 da API, exibido em banner. Testes nas Tarefas 3, 7 e 9.

---

## Estrutura de arquivos (visão geral)

```
apps/web/
  package.json, next.config.ts, tsconfig.json, postcss.config.mjs, vitest.config.ts, eslint (config da raiz), .env.example
  src/env.ts                          schema Zod do ambiente (server-only) + formatação de erro
  src/middleware.ts                   verificação do JWT, refresh proativo, redirects
  src/app/
    layout.tsx, globals.css           fontes Geist, tokens @theme, foco, reduced-motion
    not-found.tsx, error.tsx, global-error.tsx
    (auth)/login/page.tsx             + actions.ts (login), login-form.tsx (client)
    (app)/layout.tsx                  shell com menu por papel
    (app)/forbidden/page.tsx          página 403 (alvo de redirect)
    (app)/reservations/page.tsx       + loading.tsx, filters.tsx (client)
    (app)/reservations/new/page.tsx   + actions.ts, new-reservation-form.tsx (client), loading.tsx
    (app)/reservations/[id]/page.tsx  + actions.ts, cancel-dialog.tsx (client), loading.tsx, not-found.tsx
  src/lib/
    api/server.ts                     cliente de API do servidor (server-only)
    api/errors.ts                     ApiError tipado a partir do envelope de erro
    auth/session.ts                   getSession() com cache(), cookies, decodificação
    auth/tokens.ts                    nomes e opções dos cookies, verificação jose
    auth/middleware-decision.ts       decisão pura do middleware (testável)
    format/datetime.ts                formatação em São Paulo, dia local
    reservations/status.ts            rótulos, cores e ordem dos status
    reservations/actions-policy.ts    quais ações cada papel vê em cada status, e por quê
  src/components/
    brand/logo.tsx
    ui/{button,field,input,textarea,select,banner,skeleton,dialog,chip}.tsx
    reservations/{status-badge,capacity-chip,people-stepper,ticket-card,resource-photo,history-timeline}.tsx
    shell/{app-header,nav,user-menu,mobile-header}.tsx
    errors/error-ticket.tsx
  test/setup.ts
```

---

### Task 1 (Tarefa 1): Esqueleto do `apps/web`, tokens, ambiente e testes

**Files:**
- Criar: o pacote `apps/web` conforme a estrutura acima, só com os arquivos de base (`package.json`, `next.config.ts`, `tsconfig.json`, `postcss.config.mjs`, `vitest.config.ts`, `test/setup.ts`, `src/env.ts`, `src/app/layout.tsx`, `src/app/globals.css`, uma `src/app/page.tsx` provisória com o logo e um link "Entrar") e `apps/web/.env.example`.
- Modificar:
  - `turbo.json`: outputs do build web `[".next/**", "!.next/cache/**"]`, item adiado do Plano 1;
  - `scripts/setup-env.mjs`: passa a criar também `apps/web/.env`;
  - `package.json` da raiz: `pnpm dev` sobe API e web via turbo;
  - `README.md`: seção "Rodando o web".
- Teste: `apps/web/src/env.spec.ts`, `scripts/setup-env.spec.*` (o existente).

**Interfaces:**
- Produz:
  - `env` (objeto tipado, server-only) com `API_URL`, `JWT_SECRET`, `BFF_SHARED_SECRET`, `WEB_URL` e `NODE_ENV`;
  - `parseWebEnv(source): { ok: true, env } | { ok: false, message }`.

- [ ] **Passo 1:** testes de `parseWebEnv`:
  - acusa todas as chaves ausentes ou ruins de uma vez, com o motivo;
  - `JWT_SECRET` e `BFF_SHARED_SECRET` exigem no mínimo 32 caracteres, a mesma regra da API;
  - placeholder `__GENERATE__` é recusado;
  - `API_URL` e `WEB_URL` precisam ser URLs.
- [ ] **Passo 2:** testes do `setup-env` para o web:
  - cria `apps/web/.env` a partir do `.env.example`;
  - **copia `JWT_SECRET` e `BFF_SHARED_SECRET` do `apps/api/.env`** (precisam ser iguais nos dois apps), em vez de gerar novos;
  - se o `.env` do web já existe com segredo diferente do da API, avisa de forma legível e não sobrescreve;
  - `API_URL` usa a `PORT` do `apps/api/.env`.
- [ ] **Passo 3:** rodar, ver falhar, implementar e ver passar.
- [ ] **Passo 4:** montar o projeto Next 15:
  - `globals.css` com `@import "tailwindcss"` e `@theme` contendo todas as cores, raios e sombras de `design-tokens.md`, nomeados por papel (`--color-navy`, `--color-navy-hover`, `--color-ink`, `--color-brass`, `--color-status-pending-bg`… e `--radius-card: 16px` etc.);
  - foco latão;
  - `@media (prefers-reduced-motion: reduce)`;
  - `layout.tsx` com Geist e Geist Mono via `next/font/google`, `lang="pt-BR"` e metadata base;
  - `z.config(z.locales.pt())` num módulo importado pelo layout;
  - Vitest com jsdom e Testing Library (`@testing-library/jest-dom`).
- [ ] **Passo 5:** `pnpm turbo lint typecheck test build` verde, e `pnpm --filter @apex/web dev` sobe em :3000 e mostra a página provisória. Se faltar env, o boot falha com a mensagem legível.
- [ ] **Passo 6:** commit.

### Task 2 (Tarefa 2): API e contratos para o que as telas exigem

Três mudanças pequenas, test-first, na API (mesma qualidade do Plano 1: use case puro, teste de arquitetura verde).

**Files:**
- Modificar:
  - `packages/contracts/src/slots.ts` e `auth.ts`;
  - o leitor e o use case de slots livres da API;
  - os controllers de `GET /slots`;
  - `openapi.json`;
  - o README da API ("Decisões e desvios").
- Testes: os specs do leitor e use case de disponibilidade (unit e e2e) e os de contracts.

**Interfaces:**
- Produz:
  - `listSlotsQuery` ganha `availability: z.enum(['free', 'all']).default('free')`;
  - `slotResponse` ganha `available: z.boolean()`;
  - `refreshBody.refreshToken` ganha `.max(256)` (item adiado do Plano 1);
  - `GET /slots/:id` público → `publicSlotResponse = slotResponse.extend({ resource: resourceResponse })` (um controller novo, um use case `GetPublicSlot` com `Either<SlotNotFoundError, …>`). O login com `next=/reservations/new?slotId=…` e o pré-preenchimento da nova reserva precisam mostrar recurso e horário de um slot conhecido só pelo id.

- [ ] **Passo 1:** testes da disponibilidade:
  - com `availability=all`, `GET /slots` devolve também os slots do dia **ainda não iniciados que já têm ocupante**, com `available: false`;
  - com o padrão `free`, o comportamento atual se mantém, e todos têm `available: true`;
  - a resposta continua **sem nenhum dado de reserva ou passageiro**; o teste confere as chaves exatas do objeto.
- [ ] **Passo 2:** teste de contrato: um `refreshToken` de 257 caracteres dá 422 em `/auth/refresh` e `/auth/logout`. Testes de `GET /slots/:id`:
  - slot existente → 200 com recurso e `available`;
  - removido ou inexistente → 404 `SLOT_NOT_FOUND`;
  - id que não é UUID → 404, não 500;
  - a resposta não tem nenhum dado de reserva (chaves exatas).
- [ ] **Passo 3:** implementar.
  - A regra de ocupação vem de `OCCUPYING_STATUSES`, em `@apex/contracts`.
  - Regerar `openapi.json`.
  - Entrada no README: "o protótipo mostra horários já confirmados como indisponíveis; a API expõe só o booleano, nunca quem reservou".
- [ ] **Passo 4:** `pnpm turbo lint typecheck test` e `pnpm --filter @apex/api test:e2e` verdes, e o export do OpenAPI rodado duas vezes sem diff.
- [ ] **Passo 5:** commit.

### Task 3 (Tarefa 3): Regras de interface puras (formatação, status e política de ações)

**Files:**
- Criar:
  - `src/lib/format/datetime.ts`;
  - `src/lib/reservations/status.ts`;
  - `src/lib/reservations/actions-policy.ts`;
  - os specs de cada um.

**Interfaces:**
- Produz:
  - `formatTime(iso): string`, por exemplo `"15:00"`;
  - `formatDayShort(iso): string`, `"17 dez"`;
  - `formatDayLong(iso): string`, `"quarta-feira, 17 de dezembro"`;
  - `formatDateTime(iso)`;
  - `saoPauloToday(now: Date): LocalDate` e `toLocalDate(iso): LocalDate`;
  - `formatRemaining(ms): string`, `"3 h 20 min"`;
  - `STATUS_META: Record<ReservationStatus, { label, tone }>`. Rótulos do protótipo: Pendente, Confirmada, Check-in feito, Concluída, Cancelada. `tone` aponta para os tokens de status;
  - `reservationActions(input: { role: Role; reservation: Pick<ReservationResponse,'status'|'isExpired'|'slot'>; now: Date }): { confirm, checkIn, complete, cancel: ActionState }`, com `ActionState = { visible: boolean; enabled: boolean; reason?: string }`.

- [ ] **Passo 1:** testes de formatação no fuso de São Paulo, com o `TZ` do processo propositalmente em `UTC` e em `Asia/Tokyo` dentro do teste:
  - `2026-12-18T01:30:00Z` vira `"22:30"` e o dia `"17 dez"`;
  - `saoPauloToday` às 02:00Z do dia 18 devolve `2026-12-17`;
  - `formatRemaining(3h20min)` devolve `"3 h 20 min"`, e menos de 1 min devolve `"menos de 1 min"`.
- [ ] **Passo 2:** testes da política, espelhando as regras R2, R3, R4, R6 e R9 para a **interface** (a API continua sendo a fonte da segurança):
  - VIEWER nunca vê nenhuma ação;
  - PENDING mostra confirmar e cancelar; com `isExpired`, mostra só cancelar, e confirmar fica oculto;
  - CONFIRMED mostra check-in e cancelar:
    - check-in só fica habilitado de `startsAt − 2h` até antes de `endsAt`; fora disso, `reason: "O check-in abre 2 h antes do início."`;
    - cancelar fica bloqueado a menos de 4 h do início, com `reason` no formato do protótipo ("Cancelamento fechado: faltam menos de 4 h para o início") e tempo restante;
  - CHECKED_IN mostra concluir, habilitado só depois de `startsAt`;
  - COMPLETED e CANCELLED não mostram nada.

  Fronteiras exatas testadas: 4 h, 2 h e `startsAt`.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** testes verdes.
- [ ] **Passo 5:** commit.

### Task 4 (Tarefa 4): Cliente de API do servidor e sessão

**Files:**
- Criar:
  - `src/lib/api/server.ts` e `src/lib/api/errors.ts`;
  - `src/lib/auth/tokens.ts` e `src/lib/auth/session.ts`;
  - os specs.

**Interfaces:**
- Produz:
  - `apiFetch<T>(path, { method?, body?, schema: ZodType<T>, accessToken?: string | null, idempotencyKey?, next?: { revalidate?, tags? }, cache? }): Promise<T>`, que lança `ApiError`;
  - `class ApiError extends Error { status; code: ErrorCode | 'NETWORK_ERROR' | 'INVALID_RESPONSE'; message; fields?: { field, message }[] }`;
  - `isApiError`;
  - `ACCESS_COOKIE = 'apex_at'`, `REFRESH_COOKIE = 'apex_rt'` e `cookieOptions(maxAgeSeconds)`;
  - `verifyAccessToken(token, secret): Promise<{ userId, role, exp } | null>`, com HS256 e as mesmas claims da API (`iss: 'apex-api'`, `aud: 'apex-api:access'`);
  - `getSession = cache(async () => Session | null)`, com `Session = { userId, role, name?, accessToken }`. Lê o cookie e verifica, **sem** fazer refresh.

- [ ] **Passo 1:** testes do `apiFetch` com fetch mockado:
  - envia `x-apex-bff-secret`, `x-apex-client-ip` (vindo dos headers da requisição) e um `x-request-id` novo;
  - envia `Authorization` só quando há token;
  - envia `Idempotency-Key` quando recebe;
  - um erro no envelope vira `ApiError` com `code`, `message` e `fields`;
  - uma resposta fora do schema vira `INVALID_RESPONSE`, sem vazar o corpo;
  - **retry:** 2 tentativas com backoff (100 e 300 ms) só para GET, em erro de rede ou 5xx; POST, PATCH e DELETE nunca repetem;
  - **timeout:** 8 s por tentativa, via `AbortSignal.timeout`;
  - 401 com `TOKEN_EXPIRED` chega intacto a quem chamou.
- [ ] **Passo 2:** testes da sessão:
  - token válido devolve a sessão;
  - token expirado, assinatura errada ou `aud` errada devolvem `null`;
  - `getSession` chamado duas vezes no mesmo request verifica uma vez só (mock de `cookies()`).
- [ ] **Passo 3:** implementar com `import 'server-only'` nos módulos de servidor.
- [ ] **Passo 4:** testes verdes.
- [ ] **Passo 5:** commit.

### Task 5 (Tarefa 5): Componentes de UI e marca

Telas de referência:
- `Detail.dc.html`, `MobileDetail.dc.html`: `TicketCard` vertical e horizontal, `StatusBadge`;
- `NewReservation.dc.html`, `MobileNew.dc.html`: `PeopleStepper`, `CapacityChip`, campos e botões;
- `Reservations.dc.html`: banners e skeleton;
- `ErrorPage.dc.html`: o cartão de erro, que usa `TicketCard`.

**Files:**
- Criar: os componentes de `src/components/brand`, `src/components/ui` e `src/components/reservations` listados na estrutura, exceto `history-timeline` (Tarefa 10), e os specs.

**Interfaces:**
- Produz:
  - `Logo({ variant: 'light' | 'dark' })`, com o SVG exato de `design-tokens.md`;
  - `Button({ variant: 'primary' | 'secondary' | 'danger' | 'ghost', size, pending? })`, com 44px no mínimo e `pending` que desabilita e anuncia;
  - `Field({ label, error?, hint?, children })`, que liga `aria-invalid` e `aria-describedby`;
  - `Banner({ tone: 'error' | 'warning' | 'info' | 'success', title, children?, action? })`, com `role="alert"` no erro e `role="status"` nos demais;
  - `Skeleton`;
  - `Dialog`, baseado no Radix: modal no desktop e folha que sobe de baixo abaixo de 640px;
  - `StatusBadge({ status })`;
  - `CapacityChip({ capacity })`, que mostra "1 aeronave" para hangar e nada para serviço;
  - `PeopleStepper({ value, onChange, min=1, max, name })`, com input oculto para o form e botões de 44px;
  - `TicketCard({ orientation: 'horizontal' | 'vertical', responsive?: boolean, radius?, notchRadius=10, shadow: 'float' | 'photo' | 'outline', head, stub })`;
  - `ResourcePhoto({ resource, variant: 'cover' | 'strip', priority? })`.

- [ ] **Passo 1:** testes:
  - `StatusBadge` mostra o rótulo certo por status e usa o tom do token;
  - `PeopleStepper`:
    - não desce de `min` nem passa de `max`, com os botões `disabled` nos limites;
    - teclado: setas para subir e descer, e `aria-label` "Diminuir pessoas" / "Aumentar pessoas";
    - o input oculto carrega o valor;
  - `TicketCard` renderiza as duas metades com as classes de máscara da orientação e a linha do picote; com `responsive`, o vertical vira horizontal abaixo de 768px (classe utilitária, sem JS);
  - `ResourcePhoto` renderiza `next/image` quando o arquivo existe em `public/` e, quando não existe, o placeholder `#DCE5F3` com a legenda do recurso, igual ao `data-picture-slot` do protótipo. A existência é verificada no servidor com `fs`, porque as fotos só chegam no Plano 5.
- [ ] **Passo 2:** implementar seguindo as telas.
  - `TicketCard` implementa **exatamente** a técnica de máscara do v3.3 em `design-tokens.md`: duas metades com `radial-gradient` em duas camadas, sombra via `filter: drop-shadow` no wrapper, sem bolinhas pintadas.
  - Componentes com interação levam `"use client"`: `PeopleStepper`, `Dialog`.
- [ ] **Passo 3:** testes verdes.
- [ ] **Passo 4:** commit.

### Task 6 (Tarefa 6): Login, logout e middleware

Telas: `Main.dc.html` (login desktop) e `MobileLogin.dc.html`.

**Files:**
- Criar:
  - `src/app/(auth)/login/{page.tsx, login-form.tsx, actions.ts}`;
  - `src/lib/auth/middleware-decision.ts`;
  - `src/middleware.ts`;
  - `src/app/(app)/logout-action.ts`, ou equivalente;
  - os specs.

**Interfaces:**
- Consome: `apiFetch`, `authTokensResponse` e `loginBody` de contracts, `verifyAccessToken` e os cookies da Tarefa 4.
- Produz:
  - `loginAction(prev, formData): Promise<LoginState>`, com `LoginState = { fieldErrors?, formError?, values? }`;
  - `logoutAction(): Promise<never>`;
  - `decideMiddleware({ pathname, search, accessToken, refreshToken, now, verify }): Decision`, com:
    - `Decision = { kind: 'next' } | { kind: 'refresh' } | { kind: 'redirect', to: string }`;
    - a parte que chama `/auth/refresh` e aplica os cookies fica em `middleware.ts`;
  - `safeNext(next: string | null): string`, que só aceita caminhos internos que comecem com `/` e não com `//`, e cai em `/reservations` no resto.

- [ ] **Passo 1:** testes de `decideMiddleware` e `safeNext`:
  - rota protegida (`/reservations/*`) sem cookie redireciona para `/login?next=<caminho+query>`;
  - access válido com mais de 60 s segue com `next`;
  - access expirado ou com menos de 60 s, com refresh presente, gera `refresh`;
  - rota pública (`/login`, `/`) segue sempre, e `/login` com sessão válida redireciona para `next` ou `/reservations`;
  - `safeNext('https://evil.com')`, `'//evil.com'` e `'/\\evil'` caem em `/reservations`.
- [ ] **Passo 2:** testes do fluxo de refresh no middleware, com fetch mockado:
  - sucesso grava os cookies novos na resposta **e** reescreve o header `cookie` da requisição repassada, para que o Server Component do mesmo request receba o token novo (Foco 1);
  - `REFRESH_TOKEN_ROTATED` não apaga os cookies: segue, ou redireciona para a mesma URL, para usar os cookies do request concorrente (Foco 2);
  - `REFRESH_TOKEN_REUSED`, inválido ou expirado apaga os cookies e redireciona para `/login?reason=expired&next=…`;
  - erro de rede na API não desloga: segue com o token atual, ou vai para a página de erro de rede se não houver token.
- [ ] **Passo 3:** testes da `loginAction`:
  - campos inválidos dão erros por campo com as mensagens do contrato, sem chamar a API;
  - `INVALID_CREDENTIALS` gera `formError` "E-mail ou senha incorretos.", e o e-mail digitado é preservado;
  - 429 mostra a mensagem da API com o tempo de espera;
  - sucesso grava `apex_at` e `apex_rt` com as opções certas e redireciona para `safeNext(next)`.
- [ ] **Passo 4:** implementar a página fiel ao protótipo:
  - foto cheia (`ResourcePhoto`, ou o placeholder do saguão) com véu navy horizontal;
  - título "Reservas do terminal executivo";
  - card do formulário subindo −18px sobre o canhoto.

  Variantes do canhoto, derivadas de `searchParams`:
  - `reason=expired`: canhoto âmbar "Sua sessão expirou. Entre novamente para continuar.", mais para onde a pessoa volta, derivado de `next`;
  - `next` com `/reservations/new?slotId=…`: canhoto `#EAF0FA` "Depois de entrar, você continua com" mais o recurso e o horário, buscados no servidor por `slotId` em `GET /slots/:id` (Tarefa 2). Botão "Entrar e continuar a reserva";
  - direto: sem canhoto, botão "Entrar".

  Também:
  - `<details>` "Contas de demonstração" com os três e-mails;
  - link "Ver horários livres" para `/`;
  - o formulário usa `useActionState`, o botão fica `pending` e a validação no client usa `loginBody`;
  - layout mobile conforme `MobileLogin.dc.html`.
- [ ] **Passo 5:** `logoutAction` chama `POST /auth/logout` com o refresh token no corpo (público, sem access), apaga os dois cookies **mesmo se a API falhar** e redireciona para `/login`.
- [ ] **Passo 6:** testes verdes.
- [ ] **Passo 7:** commit.

### Task 7 (Tarefa 7): Shell autenticado, 403, 404 e erro

Telas:
- cabeçalho e menu: `Reservations.dc.html`, `MobileList.dc.html`;
- erros: `ErrorPage.dc.html`, `MobileError.dc.html`.

**Files:**
- Criar:
  - `src/app/(app)/layout.tsx`;
  - `src/components/shell/*`;
  - `src/components/errors/error-ticket.tsx`;
  - `src/app/(app)/forbidden/page.tsx`;
  - `src/app/not-found.tsx`, `src/app/error.tsx`, `src/app/global-error.tsx`;
  - um `loading.tsx` padrão;
  - os specs.

**Interfaces:**
- Produz:
  - `ErrorTicket({ kind: '404' | '403' | 'network', requested?: string, actions })`;
  - `requireRole(roles: Role[]): Promise<Session>` (server), que redireciona para `/forbidden?from=…` quando o papel não basta e para o login sem sessão.

- [ ] **Passo 1:** testes:
  - o menu mostra "Reservas" para todos;
  - o botão "Nova reserva" aparece só para AGENT e ADMIN;
  - o VIEWER vê o chip "Acesso de leitura" no lugar;
  - "Slots" só aparece para ADMIN e aponta para `/admin/slots`, que é criado no Plano 3;
  - `ErrorTicket` renderiza código, título, texto e cores de ícone por tipo:
    - 404 em `#EAF0FA`/`#0A2A5E`;
    - 403 em `#FFF3DC`/`#7A4F00`;
    - rede em `#FDECEA`/`#9E2B24`;
  - `requireRole(['AGENT','ADMIN'])` redireciona VIEWER para `/forbidden?from=…` (mock de `redirect`).
- [ ] **Passo 2:** implementar.
  - O layout lê `getSession()`. O nome do usuário vem de `/auth/me`, via `cache()`.
  - O menu do usuário tem "Sair", que chama `logoutAction`.
  - Mobile: header navy conforme `MobileList.dc.html`.
  - Páginas de erro: cartão de embarque com canhoto, código grande e o que foi pedido em Geist Mono.
  - `error.tsx` é Client Component, com "Tentar novamente" chamando `reset`.
- [ ] **Passo 3:** testes verdes.
- [ ] **Passo 4:** commit.

### Task 8 (Tarefa 8): Listagem de reservas

Telas:
- `Reservations.dc.html`, com os tweaks `estado` (normal / carregando / erro de rede), `role` e `sessaoExpirada`;
- `MobileList.dc.html`.

**Files:**
- Criar:
  - `src/app/(app)/reservations/{page.tsx, loading.tsx, filters.tsx}`;
  - os componentes da tabela, do cartão mobile e da faixa de dias;
  - os specs.

**Interfaces:**
- Consome: `listReservationsQuery`, `paginated(reservationResponse)`, `STATUS_META`, `formatTime` e `requireRole`.
- Produz: `ReservationsFilters`, um Client Component que atualiza `searchParams` (`status`, `date`, `page`) com `router.replace`, sem estado duplicado.

- [ ] **Passo 1:** testes:
  - `ReservationsFilters`: trocar o status atualiza a URL e volta para `page=1`; limpar remove o parâmetro;
  - a página valida `searchParams` com `listReservationsQuery`: um valor inválido é ignorado em silêncio e cai no padrão, nunca vira 500;
  - a linha da tabela mostra:
    - código em Geist Mono;
    - passageiro;
    - recurso;
    - horário "15:00 → 16:00" (seta latão);
    - pessoas, com "—" para hangar e serviço;
    - status;
  - a linha inteira é um link acessível para o detalhe;
  - estado vazio com o texto do protótipo;
  - VIEWER sem "Nova reserva".
- [ ] **Passo 2:** implementar fiel ao desktop:
  - faixa navy com título, dia e filtros;
  - tabela branca `<table>` real subindo −72px sobre a faixa;
  - cabeçalho `#F9FAFC`;
  - paginação.

  No mobile, header navy, faixa de dias da semana num card branco subindo −44px e cartões por reserva. `loading.tsx` com o skeleton do protótipo, e dados dinâmicos (`cache: 'no-store'`).
- [ ] **Passo 3:** estados:
  - `?reason=expired` não se aplica aqui, porque o middleware já redireciona;
  - o banner âmbar de sessão expirada aparece quando uma Server Action desta página recebe sessão inválida (`SESSION_EXPIRED` no estado da action): banner acima da tabela e tabela com opacidade .55, como no tweak `sessaoExpirada`;
  - erro de rede ao carregar: o `apiFetch` já tentou 2 vezes, então a página mostra o banner "Não foi possível atualizar" com "Tentar novamente";
  - quando a falha acontece num `router.refresh()`, os dados anteriores continuam na tela, como no tweak `estado`.
- [ ] **Passo 4:** testes verdes.
- [ ] **Passo 5:** commit.

### Task 9 (Tarefa 9): Nova reserva

Telas:
- `NewReservation.dc.html`, com o tweak `pessoas`;
- `MobileNew.dc.html`, com os tweaks `etapa` e `pessoas`.

**Files:**
- Criar:
  - `src/app/(app)/reservations/new/{page.tsx, actions.ts, new-reservation-form.tsx, loading.tsx}`;
  - os componentes de escolha de recurso e horário;
  - os specs.

**Interfaces:**
- Consome:
  - `GET /resources`, com `next: { revalidate: 60, tags: ['resources'] }`;
  - `GET /slots?date&availability=all`, com `tags: ['slots']`;
  - `createReservationBody`, `PeopleStepper`, `TicketCard` e `ResourcePhoto`.
- Produz:
  - `createReservationAction(prev, formData): Promise<CreateState>`, com `CreateState = { fieldErrors?, banner?: { code, message }, values? }`. Em caso de sucesso, faz `redirect('/reservations/<id>')`.

- [ ] **Passo 1:** testes da action com `apiFetch` mockado:
  - entrada inválida gera erros por campo do `createReservationBody`, inclusive CPF inválido, e nenhuma chamada;
  - envia `Idempotency-Key` igual ao campo oculto `idempotencyKey` gerado uma vez por montagem do formulário (`crypto.randomUUID()` no servidor, ao renderizar a página);
  - 409 `SLOT_NOT_AVAILABLE` vira banner com a mensagem da API;
  - 422 com `fields` vira erros por campo, por exemplo `partySize` (R7: "Comporta até 12 pessoas");
  - 403 vira banner;
  - sucesso chama `revalidateTag('slots')` e `revalidatePath('/reservations')` e redireciona.
- [ ] **Passo 2:** testes do formulário:
  - mudar Pessoas para além da capacidade:
    - esmaece os cards que não comportam (opacidade .5–.6), com o aviso "Comporta até N pessoas";
    - mostra o erro no campo;
    - deixa o botão desabilitado com "Ajuste o número de pessoas";
  - horário com `available: false` fica desabilitado e riscado, com a nota "Já confirmado";
  - o horário selecionado tem o anel latão e `aria-pressed`;
  - `?slotId=` pré-seleciona o recurso, o dia e o horário (via `GET /slots/:id`); slot inexistente ou já ocupado mostra um banner e o formulário sem seleção;
  - duplo envio: o botão fica `pending` e não envia duas vezes (Foco 4).
- [ ] **Passo 3:** implementar fiel ao desktop:
  - recursos por tipo com capa 16:10;
  - serviços com ícone em `#EAF0FA`;
  - `CapacityChip` sobre a foto;
  - seletor de data e horários em chips;
  - `PeopleStepper`;
  - "Passageiro principal" com a ajuda "Quem responde pela reserva: passageiro, tripulante ou operador.";
  - documento e matrícula em Geist Mono;
  - observações;
  - resumo em `TicketCard` com o contorno `outline`.

  No mobile, duas etapas ("escolher recurso" e "formulário"), como no protótipo, controladas por `searchParams`. A página exige AGENT ou ADMIN com `requireRole`. O link "Ver galeria" é deixado para o Plano 3, que cria a rota; aqui ele não aparece.
- [ ] **Passo 4:** testes verdes.
- [ ] **Passo 5:** commit.

### Task 10 (Tarefa 10): Detalhe da reserva, histórico e ações

Telas: `Detail.dc.html` e `MobileDetail.dc.html`.

**Files:**
- Criar:
  - `src/app/(app)/reservations/[id]/{page.tsx, actions.ts, cancel-dialog.tsx, loading.tsx, not-found.tsx}`;
  - `src/components/reservations/history-timeline.tsx`;
  - os specs.

**Interfaces:**
- Consome: `GET /reservations/:id`, `GET /reservations/:id/history`, `reservationActions` (Tarefa 3) e `TicketCard`.
- Produz:
  - `getReservation = cache((id) => …)`, compartilhado entre a página e `generateMetadata`;
  - `confirmAction(id)`, `checkInAction(id)`, `completeAction(id)` e `cancelAction(id, prev, formData)`. Todas devolvem `{ banner? }` e, no sucesso, fazem `revalidatePath('/reservations')`, `revalidatePath('/reservations/<id>')` e `revalidateTag('slots')`.

- [ ] **Passo 1:** testes:
  - `HistoryTimeline` mostra a transição ("Pendente → Confirmada"), quem fez ("Marina Alves"; "Sistema" quando `actorKind=SYSTEM`), quando (dia e hora em São Paulo) e o motivo quando existe; a ordem é cronológica;
  - os botões renderizados seguem `reservationActions`;
  - cancelar bloqueado mostra o aviso com o tempo restante, sem botão ativo;
  - o diálogo de cancelamento tem motivo opcional, conta até 300 caracteres e confirma com "Cancelar reserva";
  - 409 `SLOT_ALREADY_BOOKED` na confirmação vira banner no topo com a mensagem da API;
  - o sucesso da confirmação com `rejectedCount > 0` mostra o aviso azul "Reserva X confirmada. N pedidos recusados por conflito de horário.";
  - 404 da API chama `notFound()`.
- [ ] **Passo 2:** implementar fiel ao desktop:
  - faixa com a foto do recurso no topo;
  - `TicketCard` vertical sobreposto, com o horário grande em navy, a seta latão e o canhoto com código e status;
  - "Passageiro principal" com o documento mascarado vindo da API (o ADMIN vê o documento completo);
  - matrícula e observações;
  - linha do tempo;
  - ações.

  No mobile, cartão horizontal e diálogo em folha que sobe de baixo. O botão de cada ação usa `useFormStatus` para o estado `pending`.
- [ ] **Passo 3:** testes verdes.
- [ ] **Passo 4:** commit.

### Task 11 (Tarefa 11): Cache, revalidação e README do web

**Files:**
- Modificar:
  - pontos de fetch: auditar tags, `no-store` e `cache()`;
  - `README.md`: seção do web;
  - spec, só se algo divergir.
- Teste: `src/lib/api/cache-policy.spec.ts`.

- [ ] **Passo 1:** testes que fixam a política (um módulo `cache-policy.ts` exporta as opções de fetch por tipo de dado e é usado pelas páginas):
  - recursos e slots: `{ next: { revalidate: 60, tags: [...] } }` **sem** Authorization;
  - qualquer chamada autenticada: `cache: 'no-store'`;
  - um teste falha se `apiFetch` receber `accessToken` junto com `next.revalidate`, para que dado por usuário nunca entre no cache compartilhado.
- [ ] **Passo 2:** README:
  - como rodar o web;
  - variáveis de ambiente e por que `JWT_SECRET` e `BFF_SHARED_SECRET` são iguais aos da API;
  - a tabela de cache da spec 10.4 e o porquê de não haver cache por tempo em dado autenticado;
  - BFF e cookies httpOnly;
  - Server e Client Components: a lista dos Client Components e por quê;
  - decisões e desvios deste plano: histórico, capacidade e sessão expirada antecipados para o Plano 2; `availability=all`.
- [ ] **Passo 3:** `pnpm turbo lint typecheck test build` verde e e2e da API verde.
- [ ] **Passo 4:** commit.

---

## Fim do Plano 2: critério de pronto

- `pnpm turbo lint typecheck test build` verde; `pnpm --filter @apex/api test:e2e` verde.
- Com API e web rodando contra o seed, no navegador:
  - login com os 3 papéis;
  - listagem com filtros e paginação;
  - nova reserva com capacidade, horário ocupado riscado e erro R7;
  - detalhe com confirmar (R12), check-in, concluir, cancelar e cancelar bloqueado;
  - VIEWER só leitura e 403 em `/reservations/new`;
  - 404 de reserva;
  - sessão expirada: apagar `apex_at` e alterar `apex_rt` leva ao login com o canhoto âmbar.
- **Fidelidade:** o controlador compara cada tela (desktop 1440 e mobile 390) com a tela correspondente do canvas, lado a lado no navegador. As divergências vão numa lista e são corrigidas antes da revisão final. A lista e as capturas finais ficam no relatório do controlador.
- Nenhum token aparece no HTML, no payload RSC ou no JS do navegador. Para conferir, procure `apex_at` e `eyJ` no HTML e no payload de uma página autenticada.
