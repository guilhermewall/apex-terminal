'use client';

import { useEffect } from 'react';

/** A partir do `md` do Tailwind (48rem): o desktop, onde o painel é o card ao lado do mapa. */
const DESKTOP_QUERY = '(min-width: 48rem)';

/*
 * Memória entre remontagens. Fica no módulo de propósito: a região com chave da página (contorno de
 * navegação em produção) desmonta e monta este componente a cada resposta, então estado de React
 * não sobreviveria.
 */
/** Última seleção vista. Null = ainda nenhuma resposta nesta visita (a primeira carga não move). */
let lastSelectionKey: string | null = null;
/** Onde estava o foco do teclado na última vez que ele se moveu: dentro do painel? Em qual id? */
let lastFocus: { inPanel: boolean; id: string | null } = { inPanel: false, id: null };
/** Uma mutação do painel acabou de ser disparada: a próxima remontagem mostra o resultado. */
let mutationPending = false;

/** Chamado pelas ações do painel ao disparar (Tarefa 8): o painel novo recebe o foco. */
export function markPanelMutation() {
  mutationPending = true;
}

/** A action voltou sem trocar a página (rede, 403): nada vai remontar, nada a fazer depois. */
export function clearPanelMutation() {
  mutationPending = false;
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
 * - depois de uma mutação (`markPanelMutation`): o resultado (`feedbackIds`: banner de erro ou
 *   aviso de sucesso) ou, sem ele, o título do painel;
 * - o foco estava dentro do painel (`containerId`; ex.: o select Recurso, que relê a página): o
 *   mesmo controle pelo id, ou o título se ele sumiu;
 * - a seleção mudou (outra identidade, não a troca de dia): o título do painel (`tabIndex={-1}`).
 * Não age: na primeira carga, com a seleção desfeita, e quando o foco está em outro controle (não
 * rouba o foco de quem está digitando). No celular a folha (Radix Dialog) cuida do foco.
 */
export function PanelFocus({
  selectionKey,
  targetId,
  containerId,
  feedbackIds = [],
}: {
  selectionKey: string;
  targetId: string;
  containerId?: string;
  feedbackIds?: string[];
}) {
  // Dependência estável: a lista chega nova a cada render.
  const feedback = feedbackIds.join(' ');
  useEffect(() => {
    const previous = lastSelectionKey;
    lastSelectionKey = selectionKey;
    const mutation = mutationPending;
    mutationPending = false;
    const restore = lastFocus;

    const onFocusIn = (event: FocusEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      const container = containerId ? document.getElementById(containerId) : null;
      lastFocus = {
        inPanel: !!target && !!container?.contains(target),
        id: target?.id || null,
      };
    };
    document.addEventListener('focusin', onFocusIn);
    const cleanup = () => document.removeEventListener('focusin', onFocusIn);

    if (previous === null) return cleanup;
    if (typeof window.matchMedia !== 'function' || !window.matchMedia(DESKTOP_QUERY).matches) {
      return cleanup;
    }
    const active = document.activeElement;
    if (active && active !== document.body) return cleanup;

    if (mutation) focusFirst([...feedback.split(' '), targetId]);
    else if (restore.inPanel) focusFirst([restore.id, targetId]);
    else if (previous !== selectionKey && selectionKey !== 'none') focusFirst([targetId]);
    return cleanup;
  }, [selectionKey, targetId, containerId, feedback]);
  return null;
}
