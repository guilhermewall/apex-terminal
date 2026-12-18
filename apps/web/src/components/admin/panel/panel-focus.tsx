'use client';

import { useEffect } from 'react';

/** A partir do `md` do Tailwind (48rem): o desktop, onde o painel é o card ao lado do mapa. */
const DESKTOP_QUERY = '(min-width: 48rem)';

/**
 * Última seleção vista. Fica no módulo de propósito: a região com chave da página (contorno de
 * navegação em produção) desmonta e monta este componente a cada resposta, então estado de React
 * não sobreviveria. Null = ainda nenhuma resposta nesta visita (a primeira carga não move o foco).
 */
let lastSelectionKey: string | null = null;

/**
 * Foco depois de uma seleção no mapa (Ruling R10). O clique reescreve a URL, a região remonta e o
 * foco do teclado cairia no <body>. Quando a seleção muda (outra identidade, não a troca de dia)
 * e o foco de fato se perdeu, ele vai para o título do painel (`tabIndex={-1}`), no desktop. No
 * celular a folha (Radix Dialog) já leva o foco para dentro dela ao abrir.
 * Não age: na primeira carga, quando a seleção não mudou, quando ela foi desfeita, e quando o foco
 * está em outro controle (não rouba o foco de quem está digitando).
 */
export function PanelFocus({ selectionKey, targetId }: { selectionKey: string; targetId: string }) {
  useEffect(() => {
    const previous = lastSelectionKey;
    lastSelectionKey = selectionKey;
    if (previous === null || previous === selectionKey || selectionKey === 'none') return;
    if (typeof window.matchMedia !== 'function' || !window.matchMedia(DESKTOP_QUERY).matches) {
      return;
    }
    const active = document.activeElement;
    if (active && active !== document.body) return;
    document.getElementById(targetId)?.focus({ preventScroll: true });
  }, [selectionKey, targetId]);
  return null;
}
