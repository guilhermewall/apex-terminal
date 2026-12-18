# Plano 3: página pública, galeria e admin de slots, plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development ou superpowers:executing-plans para implementar este plano tarefa a tarefa. Os passos usam checkbox (`- [ ]`) para acompanhamento.

**Objetivo:** os extras de produto da seção 9 da spec, fiéis ao protótipo em desktop e mobile:
- página pública de disponibilidade em `/`, sem conta;
- galeria do recurso;
- mapa do dia em `/admin/slots`, com painel contextual (criar e remover slot, confirmar pedidos, check-in e concluir).

**Arquitetura:**
- **Páginas públicas:** Server Components que só falam com endpoints públicos da API (`/resources`, `/resources/:idOrSlug`, `/slots`), com `publicCache(['slots','resources'])` (revalidate 60 s). A sessão é lida só para decidir para onde vai o botão "Reservar"; nunca se busca dado de reserva ali.
- **Admin:**
  - dinâmico (`privateNoStore`), com o estado inteiro na URL: `?date=&slot=` ou `?date=&resource=&start=&end=` para o slot novo;
  - o painel é renderizado no servidor a partir de `searchParams`;
  - só o clique no mapa e os formulários são Client Components;
  - mutações em Server Actions, que chamam a API e revalidam.

**Stack:** a mesma do Plano 2 (Next.js 15 App Router, React 19, Tailwind v4 `@theme`, `@radix-ui/react-dialog`, Zod 4, Vitest + Testing Library). **Nenhuma dependência nova.** O acordeão do FAQ e o lightbox são componentes nossos; o Dialog do Radix serve ao lightbox e à folha mobile.

**Spec:** `docs/superpowers/specs/2026-12-17-apex-terminal-design.md`. Leia as seções 8.2, 9 (página pública e Admin Slots), 10.1, 10.2, 10.4 e 10.6.

**Fonte de verdade visual:** `docs/design/design-tokens.md` e as telas em `docs/design/prototype/`:

| Tela | Desktop (1440) | Mobile (390) |
|---|---|---|
| Página pública | `Home.dc.html` | `MobileHome.dc.html` |
| Galeria do recurso | `ResourceGallery.dc.html` | `MobileResource.dc.html` |
| Admin de slots | `AdminSlots.dc.html` | `MobileAdminSlots.dc.html` |

O HTML é a referência de marcação, espaçamentos, cores, textos e estados. Os `<sc-if>` e o `<script type="text/x-dc">` mostram variantes ("tweaks"), dados de exemplo e as regras de cada estado. Copie **textos literais** de lá.

**Sequência de planos:** 1 API (feito), 2 web núcleo (feito), **3 este**, 4 SSE, Brevo e webhook de revalidação, 5 fotos, CI/CD, deploy e README final, 6 Google login.

## Restrições globais

Valem todas as do Plano 2 (`docs/superpowers/plans/2026-12-18-plan-2-web-core.md`, seção "Restrições globais"), em especial:
- Next 15, não 16;
- Server Component por padrão;
- tokens só em cookies httpOnly;
- fuso `America/Sao_Paulo` via `lib/format/datetime.ts` (`TIME_ZONE`, `noonInSaoPaulo`, `formatShortDay`; nada de redeclarar);
- cores só por tokens;
- alvos de toque de pelo menos 44px, foco latão, `prefers-reduced-motion`;
- textos em pt-BR literais do protótipo;
- Conventional Commits com o porquê no corpo e `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

Além delas:
- **Política de cache:** toda chamada `apiFetch` usa `publicCache(...)` ou `privateNoStore()`. A spec `lib/api/cache-audit.spec.ts` já falha se não usar. Nas páginas públicas, só `publicCache`.
- **Nenhum dado de reserva em rota pública:** `/` e `/resources/[slug]` nunca chamam `/reservations*` nem `/slots/board`. O único dado de ocupação é `available` de `GET /slots?availability=all`.
- **Visitante anônimo não é VIEWER** (spec 9). Destino do botão de reservar:
  - sem sessão válida: `/login?next=<URL de /reservations/new?slotId=…&partySize=…, codificada>`;
  - AGENT ou ADMIN: `/reservations/new?slotId=…&partySize=…`;
  - VIEWER: os horários aparecem, mas não são links, e há a nota "Seu acesso é só de leitura.".
- **Sessão em página pública:** `lib/auth/session.ts` só verifica, nunca faz refresh (o matcher do middleware não cobre `/` nem `/resources`). Um token expirado conta como visitante.
- **O admin é só ADMIN:** `requireRole(['ADMIN'], '/admin/slots')` na página. O middleware já cobre `/admin/:path*`, e a API recusa com 403 de qualquer forma.
- **Contorno de navegação em produção** (README, "Decisões e desvios"): toda página com dados que mudam por navegação RSC (`router.push` com outros `searchParams`) usa o mesmo padrão do Plano 2. A banda fica fora do Suspense, e a região de dados fica num `<Suspense key>` novo a cada resposta, como em `app/(app)/reservations/page.tsx`, ou num `FreshRegion`, como em `app/(app)/reservations/[id]/fresh-region.tsx`. Isso vale para `/admin/slots` e para a busca da `/`. O controlador roda a sonda de navegação em produção ao fim das Tarefas 4 e 7.

## Foco de revisão

1. **Slot perto da meia-noite no mapa.** Um slot das 21:15 às 21:45, ou das 23:00 às 00:30 do dia seguinte, aparece na posição certa do eixo 06:00–24:00 de São Paulo. Um fim depois das 24:00 é cortado na borda; um início antes das 06:00 é cortado na borda esquerda. Nada sai da trilha. Teste na Tarefa 6 (`boardPosition`).
2. **Busca pública com mais pessoas do que qualquer capacidade** (`pessoas=30`). Todos os recursos com capacidade ficam esmaecidos com o aviso. Serviços e hangares (sem capacidade em pessoas) não esmaecem. Nada quebra, e os horários continuam visíveis. Teste na Tarefa 2.
3. **Pedido já resolvido por outra pessoa.** O admin clica em Confirmar num pedido que outro agente já confirmou ou recusou. A API responde 409 ou 422, o painel mostra o banner de erro e a página relê o board, sem ficar num estado impossível. Teste na Tarefa 8.
4. **`searchParams` inválidos ou velhos no admin:** `slot` de outro dia ou removido, `date=abc`, `start` depois de `end`. O resultado cai em defaults (hoje, painel de novo slot) sem 500. Teste na Tarefa 6.
5. **Visitante não vê dado de reserva.** O HTML e o payload RSC de `/` e de `/resources/[slug]` não trazem nome de passageiro, código APX ou `pendingCount`. Teste na Tarefa 2 (os loaders públicos não importam nem chamam rotas privadas) e checagem do controlador no navegador.

---

## Estrutura de arquivos (visão geral)

```
packages/contracts/src/slots.ts          + createdAt, createdBy { id, name } no slot do board
apps/api/src/modules/slots/…             board reader/presenter com o criador (Tarefa 1)
apps/web/src/
  app/page.tsx                           removido (vira (public)/page.tsx)
  app/(public)/layout.tsx                cabeçalho e rodapé públicos
  app/(public)/page.tsx                  + loading.tsx: página pública
  app/(public)/resources/[slug]/page.tsx + loading.tsx, not-found.tsx: galeria
  app/(app)/admin/slots/page.tsx         + loading.tsx, actions.ts: admin de slots
  lib/public/search.ts                   parse dos searchParams públicos
  lib/public/availability.ts             loaders públicos + agrupamento + próximo livre
  lib/public/booking-href.ts             destino do "Reservar" por sessão e papel
  lib/admin/board-query.ts               parse do estado da URL do admin
  lib/admin/board.ts                     view model do mapa (posições, rótulos, aria)
  lib/admin/panel.ts                     qual painel mostrar e com quais dados
  components/public/*                    header, footer, hero, search-form, resource-group, faq, gallery/*
  components/admin/*                     slot-board, board-legend, slot-list, panel/*, new-slot-form, panel-sheet
```

---

### Task 1: API, criador e data de criação no board

O painel do protótipo mostra "Criado por Paulo Reis, 10 dez às 09:12" (`AdminSlots.dc.html`, `BY`). O board não traz isso.

**Arquivos:**
- Modificar: `packages/contracts/src/slots.ts` (schema do slot dentro de `slotBoardResponse`)
- Modificar: o reader do board (`apps/api/src/modules/slots/domain/slot/application/repositories/slot-board.reader.ts` e a implementação Prisma em `infra/`), `interfaces/http/presenters/slot-board.presenter.ts`
- Testes: spec do presenter, do reader Prisma (integração) e e2e de `GET /slots/board`
- Gerar de novo: a exportação do OpenAPI do repositório

**Interfaces:**
- Produz: o slot do board ganha `createdAt: isoDateTime` e `createdBy: { id: string; name: string }`.

- [ ] **Passo 1: teste que falha.** No e2e de `GET /slots/board` (seed), cada slot traz `createdAt` (ISO) e `createdBy.name` igual ao nome do usuário do seed que criou o slot. Spec do presenter: mapeia os dois campos.
- [ ] **Passo 2: rodar e ver falhar.** `pnpm --filter @apex/api test:e2e -- slots-board`. Esperado: FAIL por propriedade ausente.
- [ ] **Passo 3: implementar.** O reader é modelo de leitura (infra). Ele busca os nomes dos criadores numa segunda consulta à tabela `User` (`findMany` por `id IN (...)`, só `id` e `name`) e junta em memória. Nenhum import TypeScript do módulo `identity`: a regra de direção de módulos continua `slots → nada`. Um criador ausente vira `{ id, name: 'Usuário removido' }`.
- [ ] **Passo 4: rodar e ver passar.** Rode `pnpm --filter @apex/api test`, depois `test:e2e`, depois a exportação do OpenAPI. A única diferença esperada no OpenAPI são os dois campos novos.
- [ ] **Passo 5: commit.** `feat(api): board slots carry who created them and when`.

---

### Task 2: dados públicos (busca, disponibilidade, próximo livre, destino do reservar)

**Arquivos:**
- Criar: `apps/web/src/lib/public/search.ts`, `availability.ts`, `booking-href.ts` (+ `.spec.ts` de cada)

**Interfaces:**
- Consome:
  - `fetchResources()` e `fetchDaySlots()` de `lib/reservations/new-data.ts`. Reaproveite se a política de cache servir; senão extraia para `lib/public/availability.ts` e faça `new-data.ts` importar de lá. Não duplique;
  - `saoPauloToday`, `TIME_ZONE` e `formatShortDay` de `lib/format/datetime.ts`;
  - `getSession()`.
- Produz:
  - `type PublicType = 'ALL' | 'VIP' | 'GATE' | 'HANGAR' | 'SERV'`;
  - `type DayPeriod = 'any' | 'morning' | 'afternoon' | 'night'`;
  - `parsePublicSearch(sp: Record<string, string | string[] | undefined>, now: Date): PublicSearch`, onde `PublicSearch = { type: PublicType; date: LocalDate; period: DayPeriod; people: number }`. Parâmetros da URL em pt-BR: `tipo`, `data`, `periodo`, `pessoas`. Defaults: `ALL`, hoje em São Paulo, `any`, `2`. Valor inválido cai no default; `pessoas` vai de 1 a 30 (o stepper do protótipo usa `Math.min(30, …)`); datas passadas viram hoje;
  - `getPublicAvailability(search: PublicSearch, now: Date): Promise<PublicAvailability>`, onde `PublicAvailability = { groups: ResourceGroup[]; nextFree: NextFree | null; fetchedAt: string }`.
    - `ResourceGroup = { key: Exclude<PublicType,'ALL'>; resources: PublicResourceCard[] }`, na ordem do protótipo: VIP, GATE, HANGAR, SERV.
    - `PublicResourceCard = { resource: ResourceResponse; photo: ResourcePhotoData; overCapacity: boolean; times: { slotId: string; time: string }[]; nextDay: { date: LocalDate; time: string } | null }`.
    - SERV junta `FUEL`, `CATERING` e `HANDLING`.
  - `periodMatches(startsAtIso: string, period: DayPeriod): boolean`: manhã de 06:00 a 12:00, tarde de 12:00 a 18:00, noite de 18:00 a 24:00, hora de início em São Paulo, início inclusivo e fim exclusivo;
  - `bookingHref(slotId: string, people: number | null, user: SessionUser | null): string | null`.

- [ ] **Passo 1: testes que falham.**
  - `parsePublicSearch`: defaults; `tipo=xyz` vira `ALL`; `pessoas=0` e `pessoas=99` viram limites; `data=2020-01-01` vira hoje; arrays usam o primeiro valor.
  - `periodMatches`: um slot às 22:30 de Brasília (`01:30Z` do dia seguinte) é `night` e não `morning`.
  - Agrupamento com fixtures: `pessoas=30` marca `overCapacity` em todos os recursos com `capacity`, e nunca em `capacity === null`. É o Foco de revisão 2.
  - `nextDay`: com o dia vazio para um recurso, procura nos 7 dias seguintes e para no primeiro com horário livre. Fetch mockado; o teste conta as chamadas e confere que não há chamada a mais depois que todos os recursos sem horário acharam um próximo.
  - `nextFree`: o primeiro horário livre (início mais cedo, e depois de `now` se o dia for hoje) entre os recursos visíveis.
  - `bookingHref`: anônimo gera `/login?next=%2Freservations%2Fnew%3FslotId%3D…%26partySize%3D2`; AGENT e ADMIN geram o caminho direto; VIEWER gera `null`; serviço ou hangar (`people === null`) omite `partySize`.
  - Foco de revisão 5: `availability.ts` não chama `/reservations` nem `/slots/board`. O teste espia o `fetch` mockado e confere que todas as URLs começam com `/resources` ou `/slots?`.
- [ ] **Passo 2: rodar e ver falhar.** `pnpm --filter @apex/web test -- lib/public`.
- [ ] **Passo 3: implementar.**
  - Os horários do dia vêm de `GET /slots?date=…&availability=free&partySize=…`, com `publicCache(['slots'])`. **Exceção:** quando o grupo fica esmaecido, os horários continuam aparecendo, então a busca de horários não manda `partySize` e o esmaecimento é calculado no web a partir de `capacity`. Escreva essa decisão num comentário.
  - Horários que já começaram hoje ficam de fora: a API já filtra.
  - As buscas do próximo dia são feitas em sequência, dia a dia, até 7 dias, uma chamada por dia para todos os recursos, e só para os recursos sem horário.
- [ ] **Passo 4: rodar e ver passar.**
- [ ] **Passo 5: commit.** `feat(web): public availability loaders, search params and booking destination`.

---

### Task 3: casca pública (cabeçalho, hero, FAQ e rodapé)

**Tela:** `Home.dc.html` e `MobileHome.dc.html`, tudo fora da seção de resultados.

**Arquivos:**
- Remover: `apps/web/src/app/page.tsx`
- Criar:
  - `app/(public)/layout.tsx`;
  - `app/(public)/page.tsx`, primeiro só com hero, FAQ e rodapé; os resultados entram na Tarefa 4;
  - `components/public/public-header.tsx`, `hero.tsx`, `next-free-card.tsx`, `faq.tsx` (client), `public-footer.tsx` (+ specs).

**Interfaces:**
- Consome: `getPublicAvailability(...).nextFree`, `Logo` e `TicketCard` (se o cartão "Próximo horário livre" do hero tiver o mesmo recorte; confira no HTML).
- Produz: `PublicShell`, que outras páginas públicas (Tarefa 5) reutilizam pelo layout.

- [ ] **Passo 1: testes que falham.**
  - `Faq`: começa com o primeiro item aberto (`open: 0`); abrir outro fecha o anterior; clicar no aberto fecha; `aria-expanded` e `aria-controls` corretos; o ícone gira 45° (classe), sem animação com `prefers-reduced-motion`.
  - Os textos das cinco perguntas e respostas são literais do protótipo: as versões longas no desktop e as curtas no mobile. Renderize as duas listas, cada uma visível no seu breakpoint, como o Plano 2 fez com desktop e mobile.
  - O hero sem `nextFree` esconde o cartão.
  - O rodapé tem "© 2026 Guilherme Peixoto, Apex T.", o link "Documentação da API (Swagger)" para `${API_URL}/docs` (confira o caminho do Swagger na API) e o link GitHub para `https://github.com/guilhermewall/apex-terminal`.
- [ ] **Passo 2: rodar e ver falhar.**
- [ ] **Passo 3: implementar** fiel ao HTML:
  - âncoras "Recursos" (`#recursos`) e "Dúvidas" (`#duvidas`);
  - botão "Entrar" para `/login`; com sessão válida, vira "Minhas reservas" para `/reservations`;
  - a foto do hero usa `ResourcePhoto` no modo placeholder até o Plano 5. A legenda é o texto alternativo do protótipo, "Terminal E — pátio ao entardecer, jato executivo no gate".
- [ ] **Passo 4: rodar e ver passar**, depois `pnpm --filter @apex/web build`.
- [ ] **Passo 5: commit.** `feat(web): public shell with hero, FAQ and footer`.

---

### Task 4: busca e resultados públicos

**Tela:** `Home.dc.html` e `MobileHome.dc.html`: o formulário de busca e as seções por tipo.

**Arquivos:**
- Criar: `components/public/search-form.tsx` (client: só o stepper e o envio), `resource-group.tsx`, `public-resource-card.tsx`, `results-skeleton.tsx`, `app/(public)/loading.tsx` (+ specs)
- Modificar: `app/(public)/page.tsx`

**Interfaces:**
- Consome: `parsePublicSearch`, `getPublicAvailability`, `bookingHref`, `PeopleStepper`, `CapacityChip`, `ResourcePhoto`.

- [ ] **Passo 1: testes que falham.**
  - O formulário é um `<form method="get" action="/">` com `tipo`, `data`, `periodo` e `pessoas`, e funciona sem JavaScript. O stepper atualiza um `<input type="hidden" name="pessoas">`.
  - O título é literal: `{LABEL[tipo]} livres para {p} pessoa(s)`, com `LABEL = { ALL: 'Recursos', VIP: 'Salas VIP', GATE: 'Gates', HANGAR: 'Hangares', SERV: 'Serviços de solo' }` no desktop e `'Serviços'` no mobile.
  - Subtítulo "Horários de {dia da semana}, {d} de {mês}." e o horário de atualização no formato "Atualizado às HH:MM".
  - Um card acima da capacidade fica esmaecido, mostra o aviso literal do protótipo (procure pelo `warn` no HTML) e mantém os horários.
  - Um recurso sem horário no dia mostra "Sem horários livres hoje. Próximo: 18 dez, 09:00" (com o dia e a hora do `nextDay`), ou só "Sem horários livres hoje." quando não há próximo em 7 dias.
  - Mais de 3 horários mostram os 3 primeiros e "e mais N" (Abastecimento Jet A-1 no protótipo).
  - Cada horário é um link para `bookingHref`; com `null` (VIEWER) vira texto com a nota.
  - O nome do recurso e a foto levam a `/resources/{slug}?data={date}&pessoas={p}`.
  - Filtrar por tipo esconde os outros grupos.
- [ ] **Passo 2: rodar e ver falhar.**
- [ ] **Passo 3: implementar.**
  - Os resultados ficam num `<Suspense key={…fetchedAt}>` cujo fallback é o skeleton. A banda (hero e busca) fica fora, conforme o contorno nas restrições globais.
  - Âncora `id="recursos"`.
- [ ] **Passo 4: rodar e ver passar**, depois o build.
- [ ] **Passo 5: commit.** `feat(web): public availability search and grouped results`.

---

### Task 5: galeria do recurso

**Tela:** `ResourceGallery.dc.html` (tweak `visitante`) e `MobileResource.dc.html`.

**Decisão de construção:** é uma página própria em `/resources/[slug]`, não uma intercepting route. A spec deixa a escolha ao builder. Uma rota paralela com modal somaria um segundo caminho de navegação RSC sujeito ao travamento de produção documentado. O "Fechar" volta para `/` com a busca de origem: a página recebe `data` e `pessoas` e monta o link de volta `/?data=…&pessoas=…#recursos`.

**Arquivos:**
- Criar: `app/(public)/resources/[slug]/page.tsx`, `loading.tsx`, `not-found.tsx`; `components/public/gallery/mosaic.tsx`, `lightbox.tsx` (client), `carousel.tsx` (client, mobile), `time-picker.tsx` (client), `amenities.tsx` (+ specs)
- Criar: `lib/public/resource-page.ts` (+ spec), o loader da página

**Interfaces:**
- Consome: `GET /resources/:idOrSlug` com `publicCache(['resources'])`; `GET /slots?resourceId=…&date=…&availability=all` com `publicCache(['slots'])`; `bookingHref`; `resolveResourcePhoto`. O resolver tem um parâmetro de foto da galeria: estenda-o com `resolveGalleryPhotos(resource): ResourcePhotoData[]`, que é server-only e usa a mesma checagem de arquivo em `public/`.
- Produz: `loadResourcePage(slug, search, now)`, que devolve `{ resource, photos, times: { slotId, label: 'HH:MM–HH:MM', start: 'HH:MM', available }[], date, people } | null`. `null` gera `notFound()`.

- [ ] **Passo 1: testes que falham.**
  - **Loader:** um slug desconhecido (404 da API) dá `null`; os horários vêm em ordem; um horário com `available: false` fica marcado.
  - **Horários (client):**
    - o primeiro livre começa selecionado;
    - o ocupado é `disabled`, riscado, com nota "Já confirmado";
    - o livre tem a nota "Disponível" e o selecionado "Selecionado";
    - os botões têm `aria-pressed`.
  - **CTA por sessão** (`bookingHref` com o slot selecionado):
    - staff vê "Usar {HH:MM}";
    - visitante vê "Reservar este horário" e a nota literal "Você entra com a conta do terminal e volta para a reserva das {HH:MM}.";
    - VIEWER não vê CTA;
    - sem horário livre, não há CTA, e o texto vem do protótipo ou "Sem horários livres neste dia.".
  - **Lightbox:**
    - abre na foto clicada;
    - as setas e os botões "Foto anterior" e "Próxima foto" circulam;
    - o contador mostra "{i} / {n}";
    - Esc fecha;
    - o foco volta para o gatilho;
    - a transição é `none` com `prefers-reduced-motion`.
  - **Carrossel mobile:** scroll-snap e contador; os pontos mostram no máximo 5 (protótipo `shown = 5`), com o ativo largo.
  - **Mosaico:** mostra 5 fotos e "Ver todas as N fotos" quando N passa de 5. Com menos fotos, o mosaico se ajusta sem buracos. Serviços com 2 fotos mostram as 2.
  - **Textos alternativos:** enquanto não há legendas por foto (Plano 5), cada foto tem alt "{nome} — foto {i} de {n}".
- [ ] **Passo 2: rodar e ver falhar.**
- [ ] **Passo 3: implementar** fiel ao HTML:
  - comodidades, descrição, capacidade (`CapacityChip`) e localização;
  - "Horários em {d mmm}";
  - o texto de uso: literal para sala VIP com `capacity`; para os outros tipos, uma variação coerente montada com `capacityLabel`. Registre essa escolha no relatório.
- [ ] **Passo 4: rodar e ver passar**, depois o build.
- [ ] **Passo 5: commit.** `feat(web): resource gallery page with lightbox, carousel and time picker`.

---

### Task 6: admin, dados do mapa e mapa do dia

**Tela:** `AdminSlots.dc.html` e `MobileAdminSlots.dc.html`: o mapa, a legenda, a navegação de data e a lista de horários do recurso em foco. O painel fica para a Tarefa 7.

**Arquivos:**
- Criar: `lib/admin/board-query.ts`, `lib/admin/board.ts` (+ specs); `app/(app)/admin/slots/page.tsx`, `loading.tsx`; `components/admin/slot-board.tsx`, `board-click.tsx` (client), `board-legend.tsx`, `slot-list.tsx`, `day-nav.tsx` (+ specs)
- Modificar: `components/shell/nav-items.ts`, para tirar o comentário "chega no Plano 3"

**Interfaces:**
- Consome: `GET /slots/board?date=` com `privateNoStore()` e token; `requireRole`; `STATUS_META` de `lib/reservations/status.ts` (as cores do bloco por status vêm do `ST` do protótipo; acrescente as entradas `FREE` lá ou num `BOARD_STATUS_META` ao lado, sem duplicar as cores dos outros status).
- Produz:
  - `type BoardSelection = { kind: 'slot'; slotId: string } | { kind: 'new'; resourceId: string | null; start: string; end: string } | { kind: 'none' }`;
  - `parseBoardQuery(sp, now): { date: LocalDate; selection: BoardSelection }`. Default: hoje e `none` (desktop mostra o painel de novo slot com o primeiro recurso; mobile não abre a folha);
  - `reconcileSelection(selection, board): BoardSelection`: um `slot` que não está no board do dia vira `none`;
  - `boardPosition(startsAtIso, endsAtIso, date): { leftPct: number; widthPct: number } | null`, eixo das 06:00 às 24:00 de São Paulo, com corte nas bordas; `null` se cair fora;
  - `buildBoardView(board, selection): BoardView`, com trilhas por recurso, blocos (rótulo = `pendingCount` quando pendente, `aria-label` literal como no protótipo), lista de horários do recurso em foco e as 18 células clicáveis de hora por trilha (`aria-label` "Novo slot em {recurso} às {HH:00}").

- [ ] **Passo 1: testes que falham.**
  - `parseBoardQuery`: `date=abc` vira hoje; `start` maior ou igual a `end` vira `none` (Foco de revisão 4); `slot` que não é UUID vira `none`.
  - `reconcileSelection`: um slot de outro dia vira `none`.
  - `boardPosition` (Foco de revisão 1):
    - 21:15–21:45 dá `leftPct` igual a `(15.25 / 18) * 100` e `widthPct` igual a `(0.5 / 18) * 100`;
    - 23:00 até 00:30 do dia seguinte é cortado em 100%;
    - 05:00–07:00 começa em 0;
    - 00:30–05:00 dá `null`.
  - `buildBoardView`: o `aria-label` do bloco é "Hangar 3, 11:00 às 13:00, check-in feito, APX-3M8D" quando há reserva com código. **Atenção:** o board traz `reservationId`, não o código. O aria fica sem código, a não ser que a Tarefa 7 busque a reserva. Teste só o que o board permite.
  - **Mapa:** clicar num bloco faz `router.push('/admin/slots?date=…&slot=…', { scroll: false })`; clicar numa célula vazia faz push com `resource`, `start=HH:00` e `end=HH+1:00` (a última célula vai até `23:59`).
  - Os blocos são `<button>` com `aria-label`, e o selecionado tem o anel latão.
- [ ] **Passo 2: rodar e ver falhar.**
- [ ] **Passo 3: implementar.**
  - A página usa `requireRole(['ADMIN'], '/admin/slots')`.
  - A região de dados fica num `<Suspense key>` por resposta, com a navegação de data fora dele.
  - No mobile, a disposição segue `MobileAdminSlots.dc.html` (leia o HTML: lista por recurso no lugar do eixo largo, se for o caso).
- [ ] **Passo 4: rodar e ver passar**, depois o build. O controlador roda a sonda de navegação em produção: dez trocas seguidas de seleção e de data sem travar.
- [ ] **Passo 5: commit.** `feat(web): admin slot board with URL-driven selection`.

---

### Task 7: admin, painel contextual (leitura)

**Tela:** `AdminSlots.dc.html` e `MobileAdminSlots.dc.html`: os tweaks `selecionado` de cada estado, e a folha mobile.

**Arquivos:**
- Criar: `lib/admin/panel.ts` (+ spec); `components/admin/panel/panel.tsx`, `new-slot-panel.tsx`, `free-panel.tsx`, `pending-panel.tsx`, `reservation-panel.tsx`, `read-only-panel.tsx`, `panel-sheet.tsx` (client, Radix Dialog no mobile) (+ specs)

**Interfaces:**
- Consome:
  - board, seleção e `createdBy`/`createdAt` (Tarefa 1);
  - `GET /reservations?slotId=&status=PENDING&pageSize=50` (pendente);
  - `GET /reservations/:id` com o `reservationId` do board (confirmado, check-in, concluído, cancelado);
  - tudo com `privateNoStore()`.
- Produz: `loadPanel(selection, board, session): Promise<PanelModel>`, onde `PanelModel` é uma união por `kind`: `'new' | 'free' | 'pending' | 'reservation' | 'readOnly'`, com os dados prontos para exibir.

- [ ] **Passo 1: testes que falham** (um por estado, com textos literais do protótipo):
  - `free`: "Slot livre", "{recurso}", "{a} às {b}", a capacidade, "Criado por {nome}, {d mmm} às {HH:MM}", "Criar reserva" (link para `/reservations/new?slotId=…`) e "Remover slot" (o botão chega na Tarefa 8; aqui fica um placeholder desabilitado, ou o componente já recebe a action por prop);
  - `pending`: o título "{n} pedido(s) para este horário" e uma linha por pedido com nome, pessoas (ou "Aeronave {matrícula}" para hangar), código e a hora do pedido;
  - `reservation` (CONFIRMED ou CHECKED_IN): resumo, ação rápida ("Fazer check-in" ou "Concluir", ligadas na Tarefa 8) e "Abrir reserva completa" (link para `/reservations/{id}`);
  - `readOnly`: as notas literais "Atendimento concluído. Esta reserva não aceita mais mudanças." e "Reserva cancelada. O horário volta a aceitar pedidos.";
  - `new`: o recurso pré-preenchido pela seleção;
  - **mobile:** a folha abre quando há seleção, fecha com o botão e com Esc, e fechar faz push para `?date=` sem seleção.
- [ ] **Passo 2: rodar e ver falhar.**
- [ ] **Passo 3: implementar.** O painel é Server Component. A folha só envolve o conteúdo já renderizado no servidor (passado como `children`). O painel fica dentro da mesma região com key do Suspense da Tarefa 6.
- [ ] **Passo 4: rodar e ver passar**, depois o build e a sonda de navegação em produção.
- [ ] **Passo 5: commit.** `feat(web): admin contextual panel for every slot state`.

---

### Task 8: admin, mutações (criar, remover, confirmar, check-in, concluir)

**Arquivos:**
- Criar: `app/(app)/admin/slots/actions.ts` (+ spec); `components/admin/new-slot-form.tsx` (client), `remove-slot-button.tsx` (client), `confirm-request-button.tsx` (client), `quick-action.tsx` (client) (+ specs)
- Reaproveitar: as actions de confirmar, check-in e concluir de `app/(app)/reservations/[id]/actions.ts`, se a assinatura servir. Senão, extraia o núcleo para `lib/reservations/mutations.ts` e chame dos dois lugares. Nada de duplicar o mapeamento de erros.

**Interfaces:**
- Produz:
  - `createSlotAction(prev, formData)`: `POST /slots` com o corpo validado por `createSlotBody`. Os horários HH:MM do dia, em São Paulo, são convertidos para ISO com `noonInSaoPaulo` e o offset certo; teste com 23:59;
  - `removeSlotAction(prev, formData)`: `DELETE /slots/:id`;
  - as actions de confirmar, check-in e concluir do painel.
  - Todas revalidam com `revalidateTag('slots')` e `revalidatePath('/admin/slots')`; as de reserva também revalidam `/reservations` e `/reservations/{id}`.

- [ ] **Passo 1: testes que falham.**
  - **Formulário de novo slot (client):**
    - erro imediato "O fim precisa ser depois do início.";
    - sobreposição com um slot do mesmo recurso no board, com a mensagem literal `{A|O} {recurso} já tem um slot das {a} às {b} que sobrepõe este horário.` (artigo "A" para sala, "O" para os demais, como no protótipo);
    - o botão fica desabilitado com erro;
    - a proposta tracejada no mapa é verde quando válida e vermelha quando inválida (o mapa recebe `start` e `end` pela URL; o formulário faz `router.replace` ao editar);
    - o 409 da API (`SLOT_OVERLAP` ou o código do catálogo) mostra a mesma mensagem no banner.
  - **Remover:**
    - sucesso volta ao painel de novo slot com o mesmo recurso, início e fim, e a nota "Slot das {a} às {b} removido {da|do} {recurso}.";
    - falha (409 de slot com reservas, ou rede) mostra o banner literal do tweak `removerFalha`.
  - **Confirmar** (Foco de revisão 3):
    - sucesso mostra "Reserva {code} confirmada." mais " {n} pedido(s) recusado(s) por conflito de horário." com o `rejectedCount` da resposta, e o painel vira `reservation`;
    - 409 ou 422 mostram o banner do mapeamento existente e relêem o board.
  - Check-in e concluir mudam o estado.
  - Todas as actions conferem a sessão e deixam a API dar o 403. Teste: uma action chamada por AGENT devolve o banner 403.
  - Duplo clique não dispara duas vezes (`pending` desabilita).
- [ ] **Passo 2: rodar e ver falhar.**
- [ ] **Passo 3: implementar.** Use `useActionState` e mostre as mensagens de sucesso no painel. Elas podem chegar por um parâmetro de URL efêmero (`?note=`) ou pelo estado da action. Escolha uma forma, justifique no relatório e mantenha a URL limpa depois.
- [ ] **Passo 4: rodar e ver passar**, depois o build e a spec de auditoria de cache.
- [ ] **Passo 5: commit.** `feat(web): admin slot mutations from the contextual panel`.

---

### Task 9: documentação e acabamento

**Arquivos:** `README.md` e os comentários que ainda falam de "Plano 3".

- [ ] **Passo 1:** busque `Plano 3` em `apps/web/src` e em `apps/api/src` e atualize os comentários que ficaram velhos.
- [ ] **Passo 2:** no README, "Decisões e desvios → Web":
  - página pública com cache compartilhado e o próximo horário livre em até 7 dias;
  - visitante, staff e VIEWER no botão de reservar;
  - galeria como página, não intercepting route, e por quê;
  - admin com estado na URL e painel no servidor;
  - criador do slot lido pelo modelo de leitura;
  - o contorno de navegação aplicado também a `/` e `/admin/slots`.

  Na lista de Server e Client Components, inclua os componentes novos. Nada de hospedagem ou deploy.
- [ ] **Passo 3:** rode `pnpm turbo lint typecheck test build`, `pnpm --filter @apex/api test:e2e` e `pnpm format:check`. Esperado: tudo verde.
- [ ] **Passo 4: commit.** `docs: public pages and admin slots in the README`.

---

## Fim do Plano 3: critério de pronto

- `pnpm turbo lint typecheck test build` verde; `pnpm --filter @apex/api test:e2e` verde; `format:check` limpo; exportação do OpenAPI sem diferença além da Tarefa 1.
- Com API e web rodando contra o seed, no navegador:
  - `/` anônimo: busca por tipo, data, período e pessoas; esmaecido acima da capacidade; "Próximo: …"; "Reservar" leva ao login com o cartão do horário e, depois do login, a `/reservations/new` com o horário;
  - `/resources/sala-vip-aurora`: lightbox, horários ocupados riscados, CTA de visitante e de staff;
  - `/admin/slots` como ADMIN: os 7 estados do painel, criar slot (válido, sobreposto e fim antes do início), remover, confirmar com pedidos recusados, check-in e concluir; como AGENT e VIEWER, página 403;
  - mobile 390: folha do painel e carrossel.
- **Fidelidade:** o controlador compara cada tela (1440 e 390) com o protótipo, lado a lado, e corrige as divergências antes da revisão final.
- O HTML e o payload RSC de `/` e de `/resources/*` não têm `APX-`, nomes de passageiros, `eyJ` nem `apex_at`.
- Navegação em produção: dez trocas seguidas na busca pública e no admin, sem travar.
