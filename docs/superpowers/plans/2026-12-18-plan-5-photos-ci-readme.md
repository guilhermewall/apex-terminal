# Plano 5: fotos dos recursos, CI e README final, plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development ou superpowers:executing-plans para implementar este plano tarefa a tarefa. Os passos usam checkbox (`- [ ]`) para acompanhamento.

**Objetivo:** os itens 7, 8 (só a parte de CI) e 9 da ordem de implementação da spec (§14):
- fotos reais, de licença livre, nos recursos, na Home e no login, com crédito em `CREDITS.md`;
- CI no GitHub Actions que barra PR com lint, tipos, testes, integração, drift do OpenAPI ou build quebrados;
- README final, completo e honesto, para o avaliador rodar e entender o projeto sem perguntar nada.

**Arquitetura:**
- **Fotos estáticas no repositório.** Cada foto aprovada vira um WebP de 1600px de largura em `apps/web/public/...`, gerado por um script local (`scripts/photos/process.mjs`, com `sharp`) a partir do original baixado. O mesmo script grava um manifesto (`apps/web/src/lib/resources/photo-manifest.json`) com largura, altura, `blurDataURL` (miniatura de 16px em base64), texto alternativo e crédito de cada arquivo. `photo.ts` passa a ler o manifesto: o `next/image` ganha `placeholder="blur"` (spec §10.6) e cada foto tem a sua própria legenda, no lugar de "{nome} — foto i de n". Os originais não entram no repositório.
- **Galeria em todos os espaços, capa nos serviços** (Ruling R1). Salas VIP, gates e hangares têm capa + 2 fotos; serviços só capa.
- **CI sem CD.** Um workflow `ci.yml` em PRs e pushes na `main`, com Postgres como service container. Deploy público e envio real pela Brevo são extras opcionais (decisão do usuário em 2026-12-18): não há workflow de deploy nem de "demo-reset".

**Stack:** a mesma dos Planos 1 a 4. Dependência nova só de desenvolvimento: `sharp` (na raiz do monorepo, usada pelo script de fotos; o Next já a usa em produção).

**Spec:** `docs/superpowers/specs/2026-12-17-apex-terminal-design.md`. Leia §10.6 (imagens), §12 (testes), §13 (CI), §15 (README).

**Fonte de verdade visual:** os protótipos em `docs/design/prototype/*.dc.html` com as legendas dos `data-picture-slot` (ex.: `Home.dc.html:143` "Sala VIP Aurora — salão principal"). As legendas do protótipo viram o texto alternativo das fotos.

**Sequência de planos:** 1 API, 2 web núcleo, 3 página pública e admin, 4 tempo real e e-mail (feitos), **5 este**, 6 Google login.

## Restrições globais

Valem todas as dos Planos 1 a 4, em especial:
- textos em pt-BR; Conventional Commits com o porquê no corpo e `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`;
- **nada de passo a passo de hospedagem** (Render, Vercel, Neon, conta Brevo) no repositório;
- **fotos:** só Unsplash ou Pexels, com licença livre; nada de logotipo de empresa real, pintura de companhia aérea reconhecível nem matrícula de aeronave legível; **nenhum download antes de o usuário aprovar a lista** (link, autor e licença de cada foto);
- segredos de teste em formato repetitivo (`'s'.repeat(16)`), nunca strings que parecem chave: o app do GitGuardian no GitHub não respeita o `.gitguardian.yaml`;
- nenhum `.env` real nem segredo de verdade no workflow de CI: os valores vêm do `apps/api/.env.test` e de variáveis fictícias declaradas no próprio workflow.

Valores fixos deste plano:

| O quê | Valor |
|---|---|
| Formato e largura das fotos | WebP, 1600px de largura (altura proporcional), qualidade 78 |
| Placeholder | `blurDataURL` de 16px de largura, gerado pelo script |
| Recursos com galeria | os 9 espaços (3 salas VIP, 3 gates, 3 hangares): capa + 2 fotos cada |
| Serviços | só capa (`gallery: []`); nos cards continuam com ícone |
| Fotos da casa | `/terminal/patio.webp` (Home), `/terminal/saguao.webp` (login) |
| Total de arquivos | 33 (9×3 dos espaços + 4 capas de serviços + 2 da casa), cerca de 7 MB |
| Node e pnpm no CI | os do `package.json` (`engines.node` >= 22, `packageManager`) |
| Postgres no CI | `postgres:16-alpine`, mesmo usuário e bancos do `docker-compose.yml` |

## Rulings do plano

- **R1: galeria em todos os espaços, só capa nos serviços** (decidido com o usuário em 2026-12-18). O seed de hoje gera galeria de 3 fotos para os espaços e 2 para os serviços (≈45 arquivos). A spec (§10.6) sugeria galeria completa só em 2 ou 3 destaques, mas o usuário achou estranho uns recursos com galeria e outros não. Meio-termo: os 9 espaços com capa + 2 fotos (galeria consistente), serviços só com capa (nos cards já usam ícone). Custo se estiver errado: ajustar `images` no seed e baixar mais fotos.
- **R2: sem SonarCloud.** A ideia ficou anotada no Plano 1. Exige conta externa e token, e o sinal que daria (cobertura e "code smells") já vem do lint estrito e de 1.900 testes. Entra em "Com mais tempo". Custo se estiver errado: um workflow a mais depois.
- **R3: sem CD e sem "demo-reset".** Consequência da decisão do usuário de deixar o deploy como extra. O README diz que o código está pronto para Render, Vercel e Neon sem dar o passo a passo. Custo se estiver errado: um plano de deploy curto, se o usuário pedir.
- **R4: a lista de fotos candidatas é feita pelo controlador, não por subagente.** Exige pesquisa na web e a aprovação do usuário foto a foto; fica em `docs/photos/candidates.md` (versionado, para registrar a curadoria). Custo: nenhum.

## Review Focus

1. Foto que não existe em `public/` (arquivo removido, nome errado no seed): a tela continua mostrando o placeholder com legenda, nunca uma imagem quebrada.
2. Manifesto desatualizado (arquivo em `public/` sem entrada no manifesto, ou o contrário): um teste falha e diz qual arquivo.
3. CI em PR vindo de fork ou sem secrets: tudo roda só com valores fictícios; nenhum passo depende de secret.
4. README seguido do zero numa máquina limpa (sem `.env`, sem banco): cada comando citado existe e funciona na ordem dada.
5. Peso da página: a Home e a Nova reserva não baixam as 33 fotos em tamanho cheio (só as visíveis, com `sizes` corretos, e a do topo com `priority`).

---

### Task 1: lista de fotos candidatas (controlador + usuário)

**Files:**
- Create: `docs/photos/candidates.md`

- [ ] **Step 1:** Para cada um dos 33 arquivos da tabela acima, procurar no Unsplash e no Pexels 1 candidata principal e 1 reserva que combinem com a legenda do protótipo (Sala VIP: lounge executivo sóbrio; Gate: sala de embarque pequena com vista do pátio; Hangar: hangar com jato executivo, sem matrícula legível; serviços: abastecimento, catering, handling e bagagens em aviação executiva; casa: pátio ao entardecer, saguão ao amanhecer).
- [ ] **Step 2:** Escrever `docs/photos/candidates.md` com uma tabela por arquivo: destino (`/resources/<slug>/cover.webp`…), link da página da foto, autor, licença (Unsplash License ou Pexels License), legenda (texto alternativo) e observação (o que checar: logotipo, matrícula).
- [ ] **Step 3:** Mostrar a lista ao usuário e esperar a aprovação, foto a foto. Trocar as recusadas pela reserva ou por nova busca. **Nenhum download antes do "aprovado".**
- [ ] **Step 4:** Commit: `docs: photo candidates approved for the resources`.

### Task 2: script de processamento e manifesto das fotos

**Files:**
- Create: `scripts/photos/process.mjs`, `scripts/photos/process.spec.mjs` (ou `.spec.ts` no pacote que já roda Vitest), `scripts/photos/sources.json`
- Modify: `package.json` (raiz: `sharp` em devDependencies, script `photos`)
- Create: `apps/web/src/lib/resources/photo-manifest.json` (gerado)

**Interfaces:**
- Produces: `photo-manifest.json` no formato `{ "<caminho público>": { "width": number, "height": number, "blurDataURL": string, "alt": string, "credit": { "author": string, "url": string, "license": "Unsplash License" | "Pexels License" } } }`, com chaves ordenadas.
- `sources.json`: lista `{ dest, url, author, license, alt }` tirada de `candidates.md` aprovado (só as aprovadas).

- [ ] **Step 1: teste que falha.** `processPhoto(input: Buffer, meta)` devolve `{ webp: Buffer, entry }` com largura 1600 (ou a original, se menor, sem ampliar), WebP, e `blurDataURL` começando com `data:image/webp;base64,`. Usar uma imagem sintética gerada pelo próprio `sharp` no teste (sem foto real no fixture).
- [ ] **Step 2:** Rodar e ver falhar.
- [ ] **Step 3:** Implementar `processPhoto` e o comando `pnpm photos` (lê `sources.json`, baixa cada `url` de download direto do Unsplash/Pexels para uma pasta temporária fora do repositório, processa, grava em `apps/web/public/<dest>` e escreve o manifesto). O download só roda com a lista aprovada.
- [ ] **Step 4:** Teste verde, lint e formatação.
- [ ] **Step 5:** Commit: `build: photo processing script and manifest`.

### Task 3: seed com galerias nos espaços

**Files:**
- Modify: `apps/api/prisma/seed-data/resources.ts` (+ spec do seed, se houver), README (tabela de recursos, se citar galerias)

- [ ] **Step 1: teste que falha:** os 9 espaços (`VIP_LOUNGE`, `GATE`, `HANGAR`) têm `gallery` com 2 caminhos (`/resources/<slug>/1.webp`, `2.webp`); os 4 serviços têm `gallery: []`; toda capa continua `/resources/<slug>/cover.webp`.
- [ ] **Step 2:** Ver falhar; implementar (o default de `images` vira 2 para os espaços e os 4 serviços passam `images: 0`).
- [ ] **Step 3:** `pnpm --filter @apex/api test` e `test:e2e` verdes (o e2e de recursos pode comparar galerias).
- [ ] **Step 4:** Commit: `feat(api): full galleries only for the featured resources`.

### Task 4: fotos no ar (download, manifesto, blur, legendas, créditos)

Depende da Task 1 aprovada e das Tasks 2 e 3.

**Files:**
- Create: `apps/web/public/resources/**.webp`, `apps/web/public/terminal/*.webp`, `CREDITS.md`
- Modify: `apps/web/src/lib/resources/photo.ts` (+ spec), `apps/web/src/components/reservations/resource-photo.tsx` (+ spec), `apps/web/src/app/(auth)/login/page.tsx`

- [ ] **Step 1: testes que falham:**
  - `resolveResourcePhoto`/`resolveGalleryPhotos`/`resolveHomePhoto` devolvem `blurDataURL`, `width`, `height` e o `alt` do manifesto quando a foto existe; sem arquivo, o placeholder de hoje (Review Focus 1);
  - `ResourcePhoto` renderiza `placeholder="blur"` com o `blurDataURL` quando ele vem;
  - spec de consistência: todo `.webp` em `public/resources` e `public/terminal` tem entrada no manifesto, toda entrada tem arquivo, e todo caminho do seed (capas e galerias) tem arquivo (Review Focus 2). A mensagem de falha cita o arquivo;
  - `CREDITS.md` cita autor, link e licença de cada entrada do manifesto.
- [ ] **Step 2:** Ver falhar.
- [ ] **Step 3:** Rodar `pnpm photos` com o `sources.json` aprovado; implementar a leitura do manifesto; legendas e `alt` vindos do manifesto; o login usa a foto do saguão com o mesmo mecanismo; escrever `CREDITS.md` (gerado pelo script ou à mão, mas conferido pelo teste).
- [ ] **Step 4:** Conferir no build de produção, desktop e celular: Home, Nova reserva (cards, galeria, lightbox), Detalhe (faixa), login, página de recurso. Sem imagem quebrada, com blur na carga, `sizes` coerentes (Review Focus 5), fiel ao protótipo (enquadramento `object-cover`, proporções 4:3, 16:10 e faixa).
- [ ] **Step 5:** Verificação completa; commits: `feat(web): real resource photos with blur placeholders` e `docs: photo credits`.

### Task 5: CI no GitHub Actions

**Files:**
- Create: `.github/workflows/ci.yml`
- Modify: `apps/api/src/modules/health/health.controller.ts` (+ spec), `apps/api/package.json` / `prisma.config.ts` (seed fora de `package.json#prisma`), README (badge)

- [ ] **Step 1:** Workflow `ci.yml` (`on: pull_request` e `push` na `main`; `concurrency` cancela execução velha do mesmo ref; `permissions: contents: read`):
  1. checkout; `pnpm/action-setup` (versão do `packageManager`); `actions/setup-node` com `node-version-file` ou `22` e cache do pnpm;
  2. `pnpm install --frozen-lockfile`;
  3. `pnpm format:check` e `pnpm turbo lint typecheck`;
  4. `pnpm turbo test`;
  5. service `postgres:16-alpine` com o mesmo usuário, senha e init do `docker-compose.yml` (bancos `apex` e `apex_test`); `prisma migrate deploy` no banco de teste; `pnpm --filter @apex/api test:e2e` com as variáveis do `apps/api/.env.test`;
  6. drift do OpenAPI: `pnpm --filter @apex/api openapi:export` e `git diff --exit-code -- apps/api/openapi.json` (conferir o caminho real);
  7. `pnpm turbo build` (com as variáveis fictícias que o build do web exige, declaradas em `env:` do job).
  Nada depende de secret (Review Focus 3).
- [ ] **Step 2:** Pendências do Plano 1 que aparecem no CI:
  - `SELECT 1` do `/health` com timeout (2 s), para a sonda não pendurar; teste com repositório lento;
  - seed configurado fora de `package.json#prisma` (deprecado no Prisma 7), se a versão instalada já suportar `prisma.config.ts`; senão, registrar no README e seguir.
- [ ] **Step 3:** Validar o workflow localmente o quanto der (`actionlint` se disponível; reproduzir os comandos na mesma ordem com um banco limpo). A prova final é o check verde no PR deste plano.
- [ ] **Step 4:** Commit(s): `ci: lint, tests, integration, openapi drift and build on every PR`, `fix(api): time out the health probe`.

### Task 6: README final

**Files:**
- Modify: `README.md`; remover comentários "Plano 5" restantes no código

- [ ] **Step 1:** Conferir o README contra a spec §15 e o PDF (Apêndice A), seção por seção:
  1. visão geral, badge do CI e links (Swagger local, protótipo);
  2. como rodar com Docker e sem Docker (Postgres próprio), testado do zero (Review Focus 4);
  3. variáveis de ambiente (tabela) e como rodar os testes (unitários, integração, web);
  4. credenciais dos 3 papéis (+ `agent2`);
  5. decisões técnicas (as da spec §15 já escritas, mais fotos estáticas no repositório com o caminho no banco, manifesto e CI; por que não há upload);
  6. trade-offs (inclui: throttler e hub SSE em memória = uma instância; usuários nunca são apagados, por isso os campos de ator não têm FK, ou a FK que existir);
  7. "Com mais tempo" (outbox, auto-conclusão por job, override de cancelamento com auditoria, E2E com Playwright, multi-terminal, CRUD de usuários, upload de fotos pelo admin com storage S3, validação de tipo e tamanho e redimensionamento, SonarCloud, deploy público com CD);
  8. deploy e Brevo real como extras opcionais, sem passo a passo.
- [ ] **Step 2:** Guia de avaliação curto: o que olhar primeiro (race condition, eventos, cache, tempo real) e onde está no código.
- [ ] **Step 3:** `grep -rn "Plano 5" apps packages` vazio (fora de comentários que explicam comportamento); specs do README verdes; verificação completa.
- [ ] **Step 4:** Commit: `docs: final README`.

## Fim do Plano 5: critério de pronto

- Tudo verde localmente: `pnpm turbo lint typecheck test build`, `pnpm --filter @apex/api test:e2e`, `format:check`, OpenAPI sem diferença.
- O PR deste plano mostra o check do CI verde (o GitGuardian é à parte; falso positivo é marcado pelo usuário).
- No build de produção, com o seed: as 33 fotos aparecem com blur na carga, sem imagem quebrada, na Home, Nova reserva (galeria e lightbox nos 9 espaços), Detalhe e login; celular e desktop.
- `CREDITS.md` lista autor, link e licença de cada foto; `docs/photos/candidates.md` registra a aprovação.
- README seguido do zero (clone limpo, `pnpm setup`, banco, seed, `pnpm dev`) funciona sem passo faltando.
