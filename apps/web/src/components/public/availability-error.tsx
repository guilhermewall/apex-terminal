'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { OfflineIcon } from '@/components/reservations/list/stale-data';
import { Banner, BannerAction } from '@/components/ui/banner';

/**
 * API fora na Home (R5): no lugar dos grupos, o banner de erro de rede da listagem
 * (Reservations.dc.html:76-82, `NetworkBannerSlot`): mesmo tom, ícone, ação e texto de apoio, com o
 * título falando de horários livres. "Tentar novamente" refaz a página no servidor
 * (`router.refresh`); a faixa e a busca continuam montadas.
 */
export function AvailabilityError({ className }: { className?: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Banner
      tone="error"
      floating
      icon={<OfflineIcon />}
      title="Não foi possível carregar os horários livres."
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
    </Banner>
  );
}
