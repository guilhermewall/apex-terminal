'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { CurrentPath } from './current-path';
import { ErrorTicket } from './error-ticket';

/**
 * Tela dos error boundaries (error.tsx, global-error.tsx): o tweak "rede" do ErrorPage.dc.html. No
 * BFF quase todo erro de servidor é a API que não respondeu, e em produção o Next esconde a
 * mensagem, então a tela não tenta distinguir. "Tentar novamente" refaz o RSC (router.refresh) e
 * limpa o boundary (reset), como a documentação do Next recomenda para erros de Server Component.
 */
export function ErrorBoundaryTicket({ reset }: { reset: () => void }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  return (
    <ErrorTicket
      kind="network"
      requested={<CurrentPath prefix="GET " />}
      actions={[
        {
          kind: 'retry',
          label: 'Tentar novamente',
          onRetry: () =>
            startTransition(() => {
              router.refresh();
              reset();
            }),
        },
        { kind: 'link', label: 'Voltar às reservas', href: '/reservations' },
      ]}
    />
  );
}
