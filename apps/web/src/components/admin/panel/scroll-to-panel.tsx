'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

const DESKTOP_QUERY = '(min-width: 48rem)';
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

/**
 * Seta "ir para o painel" (pedido do usuário; o protótipo não tem esta peça). Em larguras de
 * desktop onde o painel contextual quebra para baixo do mapa (ex.: 1024 px), o clique num slot
 * troca o painel fora da tela e nada visível acontece: a seta aparece, fixa embaixo no centro,
 * enquanto o painel não entrou na tela.
 *
 * - Só no desktop empilhado: o topo do painel abaixo do fim do bloco anterior (o mapa). Lado a lado
 *   não aparece; no celular a folha cuida da seleção.
 * - Só com seleção; some quando o painel aparece e não volta (a região remonta a cada resposta,
 *   então a próxima seleção ou mutação começa de novo). Assim ela não cobre o mapa para sempre.
 * - Clique: rola até o painel (sem animação com movimento reduzido) e foca o título.
 */
export function ScrollToPanel({
  selectionKey,
  panelId,
  headingId,
  label,
}: {
  selectionKey: string;
  panelId: string;
  headingId: string;
  /** "Ver detalhes do slot", ou "Ver novo slot" quando o painel é o formulário de novo slot. */
  label: string;
}) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (selectionKey === 'none') return;
    if (typeof window.matchMedia !== 'function' || !window.matchMedia(DESKTOP_QUERY).matches) {
      return;
    }
    if (typeof IntersectionObserver !== 'function') return;
    const panel = document.getElementById(panelId);
    const above = panel?.previousElementSibling;
    if (!panel || !above) return;
    const stacked = () => panel.getBoundingClientRect().top >= above.getBoundingClientRect().bottom;
    let seen = false;
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.some((entry) => entry.isIntersecting);
      if (visible) seen = true;
      setShow(!seen && !visible && stacked());
    });
    observer.observe(panel);
    return () => observer.disconnect();
  }, [selectionKey, panelId]);

  // Portal no <body>: o <aside> tem `filter` (drop-shadow-ticket), e um filtro faz do elemento o
  // bloco de contenção dos descendentes `position: fixed`. Dentro dele a seta ficaria presa ao
  // painel (fora da tela), não à janela. `show` só liga num efeito: o SSR e a hidratação não veem
  // o portal.
  if (!show) return null;
  return createPortal(
    <button
      type="button"
      aria-label={label}
      onClick={() => {
        const reduce = window.matchMedia?.(REDUCED_MOTION).matches;
        document
          .getElementById(panelId)
          ?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
        document.getElementById(headingId)?.focus({ preventScroll: true });
        setShow(false);
      }}
      className="fixed bottom-6 left-1/2 z-20 grid size-11 -translate-x-1/2 cursor-pointer place-items-center rounded-full border-0 bg-navy text-white shadow-floating hover:bg-navy-hover"
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M12 5v14M6 13l6 6 6-6" />
      </svg>
    </button>,
    document.body,
  );
}
