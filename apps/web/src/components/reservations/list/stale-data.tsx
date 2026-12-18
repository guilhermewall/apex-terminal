'use client';

import { useRouter } from 'next/navigation';
import { createContext, type ReactNode, useContext, useState, useTransition } from 'react';
import { Banner, BannerAction } from '@/components/ui/banner';
import { formatTime } from '@/lib/format/datetime';

/**
 * Erro de rede sem perder a tela (Reservations.dc.html, tweak `estado` = erro; spec §cache:
 * "a listagem mantém os últimos dados e mostra o banner"). A página (Server Component) captura a
 * falha da API e renderiza normalmente com `status="error"`; este componente, que continua montado
 * num `router.refresh()`, guarda a última árvore renderizada com dados e a mostra de novo, com o
 * banner nos pontos marcados por <NetworkBannerSlot>. Trocar de filtro é outra página (o Next
 * remonta o segmento), então dados de outro dia ou status nunca aparecem como se fossem deste.
 */
type Failure = { failed: boolean; staleAt: string | null };

const FailureContext = createContext<Failure>({ failed: false, staleAt: null });

type Snapshot = { node: ReactNode; at: string };

export function KeepLastData({
  status,
  fetchedAt,
  children,
}: {
  status: 'ok' | 'error';
  /** Quando os dados de `children` foram buscados (ISO), para "os dados das 14:02". */
  fetchedAt?: string;
  children: ReactNode;
}) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  // Guarda a árvore com dados durante a renderização (padrão "informação da renderização
  // anterior" do React): só muda quando chega outra árvore, então não entra em laço.
  if (status === 'ok' && fetchedAt && (snapshot?.node !== children || snapshot?.at !== fetchedAt)) {
    setSnapshot({ node: children, at: fetchedAt });
  }

  if (status === 'ok') {
    return (
      <FailureContext.Provider value={{ failed: false, staleAt: null }}>
        {children}
      </FailureContext.Provider>
    );
  }
  return (
    <FailureContext.Provider value={{ failed: true, staleAt: snapshot?.at ?? null }}>
      {snapshot?.node ?? children}
    </FailureContext.Provider>
  );
}

/** Ícone de wi-fi cortado do banner (Reservations.dc.html:78). */
function OfflineIcon() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
      className="shrink-0"
    >
      <path d="M2 8.5a15 15 0 0 1 20 0M5.5 12a10 10 0 0 1 13 0M9 15.5a5 5 0 0 1 6 0M12 19h.01M3 3l18 18" />
    </svg>
  );
}

/**
 * Onde o banner de erro de rede aparece (Reservations.dc.html:76-82): acima da tabela no desktop,
 * acima dos cartões no celular. Sem falha, não renderiza nada.
 */
export function NetworkBannerSlot({ className }: { className?: string }) {
  const { failed, staleAt } = useContext(FailureContext);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  if (!failed) return null;
  return (
    <Banner
      tone="error"
      floating
      icon={<OfflineIcon />}
      title="Não foi possível atualizar as reservas."
      action={
        <BannerAction
          tone="error"
          disabled={pending}
          aria-disabled={pending}
          onClick={() => startTransition(() => router.refresh())}
          className="disabled:cursor-progress disabled:opacity-80"
        >
          Tentar novamente
        </BannerAction>
      }
      {...(className !== undefined && { className })}
    >
      A API não respondeu depois de 3 tentativas.
      {staleAt && ` Você está vendo os dados das ${formatTime(staleAt)}.`}
    </Banner>
  );
}
