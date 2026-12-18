'use client';

import { type ReactNode, Suspense, useEffect, useState } from 'react';

/**
 * Um limite de Suspense novo a cada resposta do servidor (`regionKey` muda a cada render), o
 * remédio da listagem para a transição que às vezes nunca terminava no build de produção (React
 * 19.2 do Next 15.5: ver reservations/page.tsx). Aqui a resposta é a de uma Server Action que
 * revalida o Detalhe.
 *
 * Diferença: enquanto o conteúdo novo não chega, o fallback é o conteúdo ANTERIOR (a árvore já
 * resolvida da resposta passada), não o esqueleto. Sem isso, cada confirmação ou cancelamento
 * piscava a tela inteira em esqueleto por ~300 ms. O esqueleto só aparece na primeira vez.
 */
export function FreshRegion({
  regionKey,
  fallback,
  children,
}: {
  regionKey: string;
  fallback: ReactNode;
  children: ReactNode;
}) {
  const [shown, setShown] = useState<{ key: string; node: ReactNode } | null>(null);
  const previous = shown && shown.key !== regionKey ? shown.node : null;

  return (
    <Suspense key={regionKey} fallback={previous ?? fallback}>
      {children}
      {/* Só registra quando o conteúdo deste limite aparece de fato (o efeito não roda enquanto
          ele está no fallback). */}
      <OnShown onShown={() => setShown({ key: regionKey, node: children })} shownKey={regionKey} />
    </Suspense>
  );
}

function OnShown({ onShown, shownKey }: { onShown: () => void; shownKey: string }) {
  const [notify] = useState(() => onShown);
  useEffect(() => {
    notify();
  }, [notify, shownKey]);
  return null;
}
