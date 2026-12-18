import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { ErrorTicket } from '@/components/errors/error-ticket';
import { REQUESTED_HEADER } from '@/lib/auth/network-error-route';

export const metadata: Metadata = { title: 'Servidor indisponível', robots: { index: false } };

const MAX_SHOWN = 120;

/**
 * Destino do middleware (rewrite com status 503) quando a API não responde ao refresh e não há
 * access token para seguir. O URL continua o do pedido original, então "Tentar novamente"
 * recarrega o próprio pedido. O middleware informa o que foi pedido ("GET /reservations") num
 * header da requisição repassada; o texto vai como texto (React escapa) e com tamanho limitado.
 */
export default async function NetworkErrorPage() {
  const requested = (await headers()).get(REQUESTED_HEADER)?.slice(0, MAX_SHOWN) || undefined;
  return (
    <main className="flex min-h-dvh flex-col bg-canvas text-ink">
      <ErrorTicket
        kind="network"
        {...(requested !== undefined && { requested })}
        actions={[
          { kind: 'retry', label: 'Tentar novamente' },
          { kind: 'link', label: 'Voltar às reservas', href: '/reservations' },
        ]}
      />
    </main>
  );
}
