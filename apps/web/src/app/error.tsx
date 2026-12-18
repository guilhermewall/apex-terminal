'use client';

import { ErrorBoundaryTicket } from '@/components/errors/error-boundary-ticket';

/** Erro fora da área autenticada (ou no próprio layout dela): a tela avulsa. */
export default function RootError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="flex min-h-dvh flex-col bg-canvas text-ink">
      <ErrorBoundaryTicket reset={reset} />
    </main>
  );
}
