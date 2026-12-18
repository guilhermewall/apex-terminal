'use client';

import { useEffect } from 'react';
import { sameBoardHref } from '@/lib/admin/board-query';

/** A partir do `md` do Tailwind (48rem): o desktop, onde o painel é o card ao lado do mapa. */
const DESKTOP_QUERY = '(min-width: 48rem)';

/*
 * Memória entre remontagens. Fica no módulo de propósito: a região com chave da página (contorno de
 * navegação em produção) desmonta e monta este componente a cada resposta, então estado de React
 * não sobreviveria.
 */
/** Última seleção vista. Null = ainda nenhuma resposta nesta visita (a primeira carga não move). */
let lastSelectionKey: string | null = null;
/**
 * Onde estava o foco do teclado na última vez que ele se moveu: dentro do painel? Em qual id? E em
 * qual seleção (o painel daquela seleção)?
 */
let lastFocus: { inPanel: boolean; id: string | null; key: string | null } = {
  inPanel: false,
  id: null,
  key: null,
};
/** Um controle do painel (Recurso, Data) navegou para esta seleção: o foco volta para ele. */
let keepKey: string | null = null;

/**
 * Uma mutação do painel foi disparada: a remontagem em que ela chega mostra o resultado.
 * `target`: o endereço para onde o cliente navega depois da action (null = a própria resposta da
 * action, que relê a página atual). Há duas cópias: a do desktop (`PanelFocus`) e a da folha do
 * celular (`takeSheetMutation`), que abrem em momentos diferentes da mesma remontagem.
 */
type Pending = { target: string | null };
let mutation: Pending | null = null;
let sheetMutation: Pending | null = null;

/** Chamado pelas ações do painel ao disparar (Tarefa 8): o painel novo recebe o foco. */
export function markPanelMutation() {
  mutation = { target: null };
  sheetMutation = { target: null };
}

/** A action pediu outra página (`href`): só a remontagem nesse endereço mostra o resultado. */
export function expectPanelAt(href: string) {
  if (mutation) mutation = { target: href };
  if (sheetMutation) sheetMutation = { target: href };
}

/** A action voltou sem trocar a página (rede, 403): nada vai remontar, nada a fazer depois. */
export function clearPanelMutation() {
  mutation = null;
  sheetMutation = null;
}

/**
 * A página pedida depois da action não chegou no teto de tempo (o provedor avisa): a mutação não
 * vale para remontagens futuras. Não é chamado na chegada de uma região: a transição do roteador
 * termina já com o esqueleto da região nova, antes de `PanelFocus` montar, e limpar ali levava o
 * foco ao título em vez da nota (rodada 2). Uma mutação cujo destino nunca chega só valeria se o
 * mesmo endereço voltasse; a próxima mutação a substitui.
 */
export function endPanelNavigation() {
  mutation = null;
}

/** Os controles do painel que relêem a página (Recurso, Data) chamam antes de navegar. */
export function keepPanelFocus(selectionKey: string) {
  keepKey = selectionKey;
}

const landsOn = (pending: Pending | null, stateHref: string) =>
  !!pending && (pending.target === null || sameBoardHref(pending.target, stateHref));

/**
 * A folha do celular abriu no endereço `stateHref`: é o resultado de uma mutação? Consome.
 * Fora disso a folha não leva o foco ao erro do formulário (ele pode ser só a validação local).
 */
export function takeSheetMutation(stateHref: string): boolean {
  if (!landsOn(sheetMutation, stateHref)) return false;
  sheetMutation = null;
  return true;
}

function focusFirst(ids: Array<string | null>): boolean {
  for (const id of ids) {
    const element = id ? document.getElementById(id) : null;
    if (!element || element.hasAttribute('disabled')) continue;
    element.focus({ preventScroll: true });
    if (document.activeElement === element) return true;
  }
  return false;
}

/**
 * Foco do teclado quando o painel remonta (Ruling R10 e Tarefa 8). O clique no mapa ou a resposta
 * de uma action troca a região inteira, e o foco cairia no <body>. No desktop, com o foco perdido:
 * - depois de uma mutação (`markPanelMutation`), na página que ela esperava (`stateHref`): o
 *   resultado (`feedbackIds`: banner de erro ou aviso de sucesso) ou, sem ele, o título do painel;
 * - o foco estava dentro do painel (`containerId`) e a seleção é a mesma, ou é a que um controle do
 *   painel pediu (`keepPanelFocus`; ex.: o select Recurso, que relê a página): o mesmo controle
 *   pelo id, ou o título se ele sumiu. Uma seleção nova vinda do mapa com o foco ainda no painel
 *   (o Safari não foca o botão clicado) vai para o título;
 * - a seleção mudou (outra identidade, não a troca de dia): o título do painel (`tabIndex={-1}`).
 * Não age: na primeira carga, com a seleção desfeita, e quando o foco está em outro controle (não
 * rouba o foco de quem está digitando). No celular a folha (Radix Dialog) cuida do foco.
 */
export function PanelFocus({
  selectionKey,
  stateHref,
  targetId,
  containerId,
  feedbackIds = [],
}: {
  selectionKey: string;
  /** O endereço do estado que a página desenhou (com o aviso, quando há). */
  stateHref: string;
  targetId: string;
  containerId?: string;
  feedbackIds?: string[];
}) {
  // Dependência estável: a lista chega nova a cada render.
  const feedback = feedbackIds.join(' ');
  useEffect(() => {
    const previous = lastSelectionKey;
    lastSelectionKey = selectionKey;
    const landed = landsOn(mutation, stateHref);
    if (landed) mutation = null;
    const kept = keepKey === selectionKey;
    keepKey = null;
    const restore = lastFocus;

    const onFocusIn = (event: FocusEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      const container = containerId ? document.getElementById(containerId) : null;
      lastFocus = {
        inPanel: !!target && !!container?.contains(target),
        id: target?.id || null,
        key: selectionKey,
      };
    };
    document.addEventListener('focusin', onFocusIn);
    const cleanup = () => document.removeEventListener('focusin', onFocusIn);

    if (previous === null) return cleanup;
    if (typeof window.matchMedia !== 'function' || !window.matchMedia(DESKTOP_QUERY).matches) {
      return cleanup;
    }
    // No desktop a folha não abre: a cópia dela não vale para depois.
    if (landed) sheetMutation = null;
    const active = document.activeElement;
    if (active && active !== document.body) return cleanup;

    if (landed) focusFirst([...feedback.split(' '), targetId]);
    else if (restore.inPanel && (kept || restore.key === selectionKey)) {
      focusFirst([restore.id, targetId]);
    } else if (previous !== selectionKey && selectionKey !== 'none') focusFirst([targetId]);
    return cleanup;
  }, [selectionKey, stateHref, targetId, containerId, feedback]);
  return null;
}
