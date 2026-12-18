'use client';

import { ErrorBoundaryTicket } from '@/components/errors/error-boundary-ticket';

/** Erro numa tela autenticada: a tela de erro aparece dentro do shell (o menu continua). */
export default function AppError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <ErrorBoundaryTicket reset={reset} />;
}
