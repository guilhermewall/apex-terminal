import { cx } from '@/components/ui/cx';
import { formatTime } from '@/lib/format/datetime';

/**
 * Indicador da faixa navy (Reservations.dc.html:49, MobileList.dc.html:27): ponto verde com halo
 * e texto #A8E6D2. O protótipo diz "Atualizando ao vivo, última às 14:52" / "Ao vivo"; a
 * atualização ao vivo (SSE) só chega no Plano 4, então até lá o texto diz só a hora dos dados,
 * para não prometer o que a tela ainda não faz. Decisão do controlador (revisão da Task 8): aceito
 * no Plano 2; o texto "ao vivo" do protótipo volta no Plano 4, junto com o SSE.
 */
export function LiveStatus({
  at,
  compact = false,
  className,
}: {
  at: string;
  /** Celular: ponto de 7px e respiro de 6px (desktop: 8px e 8px). */
  compact?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cx(
        'inline-flex items-center text-[13px] text-live-text',
        compact ? 'gap-1.5' : 'gap-2',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cx(
          'shrink-0 rounded-full bg-live-dot shadow-live-halo',
          compact ? 'size-[7px]' : 'size-2',
        )}
      />
      Atualizado às {formatTime(at)}
    </span>
  );
}
