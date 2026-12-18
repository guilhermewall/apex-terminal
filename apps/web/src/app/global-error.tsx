'use client';

import { ErrorBoundaryTicket } from '@/components/errors/error-boundary-ticket';
import { fontVariables } from './fonts';
import './globals.css';

/** Erro no root layout: substitui o documento inteiro, então traz html, body, fontes e CSS. */
export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="pt-BR" className={fontVariables}>
      <body>
        <main className="flex min-h-dvh flex-col bg-canvas text-ink">
          <ErrorBoundaryTicket reset={reset} />
        </main>
      </body>
    </html>
  );
}
