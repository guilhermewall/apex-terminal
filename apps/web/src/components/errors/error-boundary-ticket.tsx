'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { CurrentPath } from './current-path';
import { ErrorTicket } from './error-ticket';

/**
 * Tela dos error boundaries (error.tsx, global-error.tsx): o cartão de erro genérico (500, "Algo
 * deu errado"). Em produção o Next esconde a mensagem e o código do erro no cliente, então o
 * boundary não sabe se foi a API; a variante "rede" fica para /network-error, onde o middleware
 * sabe. "Tentar novamente" refaz o RSC (router.refresh) e limpa o boundary (reset), como a
 * documentação do Next recomenda para erros de Server Component.
 */
export function ErrorBoundaryTicket({ reset }: { reset: () => void }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  return (
    <ErrorTicket
      kind="error"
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
