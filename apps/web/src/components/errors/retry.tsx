'use client';

import { type ReactNode, useEffect, useState } from 'react';
import { formatTime } from '@/lib/format/datetime';

/**
 * "Tentar novamente" da tela de erro de rede (ErrorPage.dc.html:49-51). A hora da tentativa fica na
 * sessionStorage porque a tela some ao tentar: o `reset` do error boundary remonta a tela e a
 * página de erro de rede recarrega. Se ela voltar no mesmo endereço em até 1 min, a tentativa
 * falhou e o aviso âmbar "Ainda sem resposta às HH:MM" aparece, como no protótipo.
 */
const KEY = 'apex:retry-at';
const RECENT_MS = 60_000;

/** A tentativa vale para o endereço em que foi feita: um erro em outra tela não herda o aviso. */
const currentPath = () => window.location.pathname + window.location.search;

function markRetry() {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ at: Date.now(), path: currentPath() }));
  } catch {
    // Armazenamento bloqueado: só não haverá o aviso de "ainda sem resposta".
  }
}

function recentRetry(): number | null {
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
    if (typeof stored !== 'object' || stored === null) return null;
    const { at, path } = stored as { at?: unknown; path?: unknown };
    if (typeof at !== 'number' || path !== currentPath()) return null;
    return Date.now() - at <= RECENT_MS ? at : null;
  } catch {
    return null;
  }
}

/** Sem `onRetry`, recarrega a página (o URL é o pedido original, via rewrite do middleware). */
export function RetryButton({
  onRetry,
  className,
  children,
}: {
  onRetry?: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        markRetry();
        if (onRetry) onRetry();
        else window.location.reload();
      }}
    >
      {children}
    </button>
  );
}

export function RetryStatus({ className }: { className?: string }) {
  const [at, setAt] = useState<number | null>(null);
  // Lido depois de montar: a sessionStorage não existe no servidor.
  useEffect(() => setAt(recentRetry()), []);
  if (at === null) return null;
  return (
    <p role="status" className={className}>
      Ainda sem resposta às {formatTime(new Date(at).toISOString())}. Se continuar, avise a equipe
      de TI do terminal.
    </p>
  );
}
