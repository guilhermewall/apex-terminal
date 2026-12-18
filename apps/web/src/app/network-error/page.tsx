import type { Metadata } from 'next';
import Link from 'next/link';
import { buttonClasses } from '@/components/ui/button';

export const metadata: Metadata = { title: 'Servidor indisponível', robots: { index: false } };

/**
 * Destino do middleware quando a API não responde ao refresh e não há access token para seguir
 * (o URL continua o pedido original, via rewrite). Textos do tweak "rede" de ErrorPage.dc.html.
 * Provisória: a Tarefa 7 troca o miolo pelo ErrorTicket kind="network".
 */
export default function NetworkErrorPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-canvas px-4 py-12">
      <section className="flex max-w-lg flex-col gap-4 rounded-card bg-surface p-8 shadow-floating">
        <p className="font-mono text-sm text-ink-secondary">503</p>
        <h1 className="text-2xl font-semibold tracking-[-0.02em] text-ink">
          Não foi possível falar com o servidor
        </h1>
        <p className="text-[15px] leading-normal text-ink-tertiary">
          A API não respondeu. Nada foi alterado nas suas reservas. Tente de novo em alguns
          segundos.
        </p>
        <div className="flex flex-wrap gap-3">
          {/* href vazio recarrega o endereço pedido (o rewrite mantém o URL original). */}
          <a href="" className={buttonClasses({ size: 'xl' })}>
            Tentar novamente
          </a>
          <Link href="/" className={buttonClasses({ variant: 'secondary', size: 'xl' })}>
            Ver horários livres
          </Link>
        </div>
      </section>
    </main>
  );
}
