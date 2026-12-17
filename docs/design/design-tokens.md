# Apex Terminal — tokens do protótipo (v3, navy institucional + camadas)

Canvas: https://claude.ai/artifact/WCzKYwyTZhW7pGTy5UxzLA (slug ec8586f7-b68c-42ad-a5bc-48d820d7ab23)

## Cores
- navy (primária, botões, header mobile, horários) #0A2A5E · hover #123E86 · navy profundo (overlay) #061A3D
- tinta clara (seleção, item ativo, chips de comodidade) #EAF0FA
- fundo app #F4F6FA · superfície #FFFFFF · borda #E1E6EF · borda de input #D3DAE6
- texto #0F1B33 · secundário #5A6478 · terciário #3B4559
- latão #C9A56A — só acento: ponto do logo, seta entre horários, anel do horário selecionado
- placeholder de foto #DCE5F3 (texto #3B5A8F)
- status (fundo / texto / ponto):
  - Pendente #FFF3DC / #7A4F00 / #D99A1E
  - Confirmada #E4ECFB / #1A3F8F / #2F5FCC
  - Check-in feito #DDF3EC / #0F6B53 / #13976F
  - Concluída #ECEFF4 / #3B4559 / #7C869A
  - Cancelada #FDECEA / #9E2B24 / #D6483D
- erro: texto #9E2B24, borda #D6483D, banner #FDF0EE / #F1C2BC

## Tipo
- Geist em tudo (400/500/600/700). Títulos 600 com letter-spacing -0.02 a -0.025em (h1 34 desktop / 26–30 mobile).
- Horários: 700, algarismos tabulares, -0.04em (52px no cartão do detalhe, 18–20px em listas).
- Geist Mono só para códigos APX-XXXX, matrículas e documento.
- Instrument Serif saiu (pedido de visual mais moderno).

## Forma
- Raios: cards 16, modais 18–20, botões 12 (mobile 14), inputs 10, chips 999.
- Sombra só em elementos flutuantes (cartão de embarque, modais): 0 12px 40px rgba(10,42,94,.14).

## Logo
"A" de traço único (perna direita vira a barra) + ponto latão no vértice, wordmark "apex" 600 e "terminal" em cinza.
SVG: `<path d="M5 28 L16 5 L25 23 L8 23" stroke-width="2.4" round/>` + `<circle cx="16" cy="5" r="2.4" fill="#C9A56A"/>` (viewBox 0 0 32 32).

## Elemento marcante
Cartão de embarque: horário início → fim grande em navy, picote tracejado com recortes circulares, código e status no canhoto. Usado no detalhe (desktop e mobile) e no resumo da nova reserva.

## Imagens
- Pertencem ao recurso (`imageUrl` / galeria estática no seed). Listagem: só ícone por tipo.
- Nova reserva: cards com capa 16:10 (salas VIP, gates, hangares); serviços (combustível, catering, handling) usam ícone em fundo #EAF0FA.
- Galeria: mosaico 1 grande + 4 pequenas, "Ver todas as 8 fotos" → lightbox escuro #0A1428 com ‹ ›, contador "1 / 8", fechar X.
- Mobile: carrossel com scroll-snap, pontos (o ativo alongado) e contador.
- Detalhe: faixa de foto do recurso no topo com o cartão sobreposto.

## Comportamentos desenhados
Skeleton e erro de rede com "Tentar novamente" mantendo os dados antigos (listagem, tweak `estado`); horário já confirmado = botão desabilitado riscado; 409 da API em banner no topo; cancelar bloqueado a <4h com tempo restante; VIEWER = faixa de só leitura; diálogo de cancelamento com motivo opcional (bottom sheet no mobile). Alvos ≥44px, foco visível.

## v3 (17 dez 2026)

### Layout do canvas
- Linha desktop (y=0, 80px entre frames): Home 1440×3420 → Login 1440×860 → Reservas 1440×1000 → Nova reserva 1440×1700 → Galeria 1440×1080 → Detalhe 1440×1100 → Admin slots 1440×1040 → Erros 1440×860.
- Linha mobile (y=3800): MobileHome 390×3080 → MobileList → MobileNew → MobileResource → MobileDetail → MobileLogin → MobileAdminSlots → MobileError (390×844).
- Home é o primeiro da `order`. Login continua no arquivo `Main.dc.html`.

### Efeito de camadas (assinatura v3)
Uma superfície por trás da outra, sempre com a de cima em branco e sombra flutuante `0 12–24px 40–60px rgba(10,42,94,.14–.35)`:
- Home: foto de capa cheia + véu navy (`linear-gradient` 180°, .72 → .2 → .82 de #061A3D) + card de busca sobreposto (margin-top −84px desktop / −116px mobile, raio 22/20) + mini cartão de embarque girado −2° flutuando na foto.
- Login: foto cheia + véu horizontal (90°, .9 → .25) + canhoto #EAF0FA "depois de entrar, você continua com…" por trás do card do formulário (form sobe −18px sobre ele).
- Reservas desktop: faixa navy no topo do conteúdo (título, dia, filtros) + tabela branca subindo −72px sobre ela.
- Reservas mobile: header navy + faixa de dias da semana (card branco) subindo −44px.
- Nova reserva mobile, Detalhe, Galeria mobile: foto do recurso + card sobreposto (−48 a −72px).

### Capacidade
- `capacity` por recurso: Sala VIP Aurora 12, Boreal 6, Austral 20; Gates E1/E2/E4 16; Hangares "1 aeronave"; serviços sem capacidade ("não contam pessoas").
- Chip de capacidade sobre a foto (canto sup. esq., branco, raio 999, ícone de pessoas, 12–13px) nos cards de Home e Nova reserva; chip no título da Galeria.
- Campo Pessoas = stepper (− número +), botões 36–44px, número 17–18px 700 tabular. Erro: borda #D6483D + texto #9E2B24 nomeando o limite e uma alternativa; botão "Criar reserva" vira desabilitado (#E1E6EF / #5A6478).
- Cards que não comportam o grupo: opacidade .5–.6 + "Comporta até N pessoas" / "Pequena para N pessoas" em #9E2B24.

### Componentes novos
- Busca da Home: campos sem borda dentro de um card único, separados por fios 1px #E1E6EF; rótulo 13px 500 #3B4559, valor 16px.
- Grupo de recursos (Home desktop): coluna de título 220px + grade auto-fill minmax(220px,1fr); fio #E1E6EF entre grupos. Mobile: carrossel horizontal com scroll-snap, cards 244px.
- Horários livres em chip #EAF0FA / #0A2A5E, 13–14px 600 tabular.
- FAQ: acordeão de um item aberto; botão 60–72px, ícone + que gira 45° (círculo #EAF0FA quando aberto).
- Rodapé navy: logo, links (GitHub, Documentação da API (Swagger), Entrar) em #C7D3E8, "© 2026 Guilherme Peixoto, Apex T." 13–14px.
- Tabela de reservas: `<table>` real, cabeçalho #F9FAFC, coluna Pessoas (— para hangar/serviço).
- Tweaks: Login `vindoDaHome`; Galeria (desktop e mobile) `visitante` (botão vira "Reservar este horário" → login); Nova reserva desktop `pessoas`; Nova reserva mobile `etapa` + `pessoas`; Reservas `estado`.

### Lacunas fechadas (v3.1)
- Slots (ADMIN): mapa do dia por recurso numa trilha 06–24h (grade a cada 3h; livre = #EAF0FA borda #9DB2D6; reservado = #0A2A5E; slot proposto = borda tracejada 1.5px, verde #13976F se livre, vermelho #D6483D se sobrepõe; slot em conflito ganha anel 2px #D6483D). Formulário "Novo slot" valida ao digitar: "O Hangar 3 já tem um slot das 14:00 às 16:00 que sobrepõe este horário." / "O fim precisa ser depois do início."; botão desabilitado com erro. Mobile: lista por recurso + bottom sheet.
- Menu: "Slots" só aparece para ADMIN; VIEWER não vê "Nova reserva" e ganha o chip "Acesso de leitura" no lugar do botão (tweak `role` na listagem).
- Sessão expirada: âmbar (#FFF3DC / #7A4F00, borda #F0D49A), texto fixo "Sua sessão expirou. Entre novamente para continuar." + para onde a pessoa volta. Listagem: banner acima da tabela, tabela a .55. Login: canhoto âmbar atrás do card (mesma camada do canhoto de horário). Tweaks: listagem `sessaoExpirada`; login e login mobile `origem` (vindo da Home / sessão expirada / direto).
- Páginas de erro = cartão de embarque: lado esquerdo ícone 56px em quadrado colorido + título + texto + ações; canhoto com código grande (404/403/503) e o que foi pedido em Geist Mono. Cores do ícone: 404 #EAF0FA/#0A2A5E, 403 #FFF3DC/#7A4F00, rede #FDECEA/#9E2B24. Tweak `tipo` (404, 403, rede). Correspondem a not-found.tsx e error.tsx.
- "Passageiro principal" com ajuda "Quem responde pela reserva: passageiro, tripulante ou operador." (Nova reserva e Detalhe, desktop e mobile; a listagem mantém "Passageiro").

### Slots com painel contextual (v3.2)
- Estados do slot no mapa (bloco = `<button>` com aria-label "Recurso, 15:00 às 16:00, pendente, 3 pedidos"): livre #EAF0FA borda #9DB2D6; pendente #FCE3B0 borda #D99A1E, texto #7A4F00 com o nº de pedidos dentro; confirmado #0A2A5E; check-in #13976F; concluído #C9D0DC borda #7C869A; cancelado listrado 135° #FDECEA/#F6C9C4 com borda tracejada #D6483D. Legenda do mapa lista os seis.
- Seleção: anel latão `box-shadow: 0 0 0 2px #fff, 0 0 0 4px #C9A56A` + z-index acima dos vizinhos + `aria-pressed="true"`; a linha correspondente da tabela ganha fundo #F9F5EC. O slot proposto (novo) usa o mesmo anel.
- Área vazia: cada hora de cada trilha é um `<button>` transparente ("Novo slot em Hangar 3 às 15:00"), cursor copy, hover rgba(10,42,94,.06); os fios da grade saem das bordas desses botões (#EEF1F6, a cada 3h #DCE2EC).
- Painel contextual (desktop: card ao lado do mapa, `aria-live="polite"`; mobile: bottom sheet `role="dialog"` ao tocar o cartão do slot). Cabeçalho comum: badge de status + recurso + horário grande com seta latão + fio tracejado (canhoto). Conteúdo por estado:
  - vazio → formulário "Novo slot" pré-preenchido (recurso e hora clicados, 1h), mesma validação de sobreposição.
  - livre → capacidade, data, "Criado por"; ações "Criar reserva neste horário" (primária) e "Remover slot" (secundária vermelha #9E2B24, borda #EBB3AC). Erro de remoção: "Este slot tem reservas ativas e não pode ser removido." (banner de erro). Sucesso volta ao formulário com aviso verde.
  - pendente → "N pedidos para este horário" + linha "Cada slot aceita uma reserva confirmada: confirmar um pedido recusa os outros por conflito." + lista de pedidos (nome 600, pessoas, código Geist Mono, botão "Confirmar" 44px). Após confirmar: aviso azul #E4ECFB/#1A3F8F "Reserva X confirmada. N pedidos recusados por conflito de horário."
  - confirmado / check-in → resumo (Passageiro principal, Pessoas, Código) + ação rápida "Fazer check-in" ou "Concluir atendimento" + "Abrir reserva completa" (→ Detalhe). Sem histórico nem cancelamento no painel.
  - concluído / cancelado → mesmo resumo só leitura + nota cinza + "Abrir reserva completa".
- Mobile: cartão do slot com faixa de 6px na cor do estado à esquerda, subtítulo (pedidos disputando / passageiro e código / "Sem pedidos"); mini trilha 06–24h decorativa (aria-hidden) acima da lista.
- Tweaks: `selecionado` (desktop: vazio, livre, pendente, confirmado, check-in, concluído, cancelado; mobile também "nenhum") e `removerFalha`.

### TicketCard (v3.3): vão transparente no picote
- O recorte do picote é um VÃO de verdade (transparente, mostra foto/faixa/fundo atrás). Nada de bolinhas pintadas.
- Estrutura: o card é dividido no picote em duas metades brancas; cada metade tem uma máscara que corta um quarto de círculo (raio 10px) nos cantos da borda do picote. As duas metades juntas formam o semicírculo. Funciona com qualquer altura de conteúdo (não depende de Y fixo).
  - Horizontal (picote atravessa o card): `.tk-t` em cima (cortes em 0 100% e 100% 100%), `.tk-b` embaixo (cortes em 0 0 e 100% 0). Raios: topo `R R 0 0`, base `0 0 R R`.
  - Vertical (canhoto à direita): `.tk-l` à esquerda (cortes em 100% 0 e 100% 100%), `.tk-r` no canhoto (cortes em 0 0 e 0 100%).
  - Máscara de uma metade (ex. `.tk-t`): `mask: radial-gradient(circle at 0 100%, #0000 10px, #000 10.5px) left/51% 100% no-repeat, radial-gradient(circle at 100% 100%, #0000 10px, #000 10.5px) right/51% 100% no-repeat` (+ `-webkit-mask` igual). Duas camadas, cada uma cobrindo ~metade, somadas: não precisa de `mask-composite`.
- Linha do picote: `border-top: 2px dashed #E1E6EF` com recuo de 14px em relação aos vãos (horizontal); no vertical, span absoluto `left:-1px; top/bottom:16px; border-left: 2px dashed #E1E6EF`.
- Sombra: no elemento externo (o card vira wrapper sem fundo), `filter: drop-shadow(...)`, que segue o recorte. Equivalências usadas (blur ~0,6× do box-shadow antigo): flutuante `drop-shadow(0 12px 24px rgba(10,42,94,.14))`; Home sobre foto `drop-shadow(0 18px 30px rgba(6,26,61,.35))`. Card que tinha borda 1px (resumo da Nova reserva) troca a borda por `drop-shadow(0 0 1px rgba(10,42,94,.28)) drop-shadow(0 1px 2px rgba(10,42,94,.08))`, que contorna o vão.
- Onde está: Home (horário livre sobre a foto), Detalhe e Erro desktop (vertical), Detalhe mobile, Erro mobile, resumo da Nova reserva, painel e folha do slot em Slots (desktop e mobile). Login/MobileLogin, MobileHome e MobileNew não usam o cartão.
- Implementação: componente `TicketCard` com props `orientation: 'horizontal' | 'vertical'`, `notchRadius = 10`, `radius`, `shadow`, slots `head` e `stub`. Duas metades com as classes acima (ou utilitários Tailwind arbitrários `[mask:...]`). Em largura estreita o vertical deve virar horizontal (o canhoto desce).
