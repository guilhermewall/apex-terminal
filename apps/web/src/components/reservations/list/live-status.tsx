import { cx } from '@/components/ui/cx';
import { formatTime } from '@/lib/format/datetime';

/** O que o indicador mostra (Plano 4, Ruling R3). `connecting` aparece como `offline`. */
export type LiveIndicatorState = 'live' | 'reconnecting' | 'offline';

function label(state: LiveIndicatorState, time: string, compact: boolean): string {
  switch (state) {
    case 'live':
      return compact ? 'Ao vivo' : `Atualizando ao vivo, última às ${time}`;
    case 'reconnecting':
      return compact ? 'Reconectando' : `Reconectando, última às ${time}`;
    case 'offline':
      return `Atualizado às ${time}`;
  }
}

/** O que o leitor de tela ouve quando o estado muda (só a troca de estado, nunca a hora). */
const ANNOUNCED: Record<LiveIndicatorState, string> = {
  live: 'Atualizando ao vivo',
  reconnecting: 'Reconectando',
  offline: 'Sem atualização ao vivo',
};

/**
 * Indicador da faixa navy (Reservations.dc.html:49, MobileList.dc.html:27): ponto com halo e
 * texto #A8E6D2. O "ao vivo" do protótipo voltou com o SSE (Plano 4); o protótipo só mostra esse
 * estado, e os outros dois são do Ruling R3:
 * - ao vivo: "Atualizando ao vivo, última às 14:52" / "Ao vivo", ponto verde com halo;
 * - reconectando: "Reconectando, última às 14:52" / "Reconectando", ponto âmbar (o do status
 *   pendente), sem o halo verde;
 * - sem conexão (sessão encerrada, navegador sem EventSource): "Atualizado às 14:52" nas duas
 *   larguras, sem ponto.
 * A hora é a dos dados na tela (`at`), que muda a cada releitura. Leitor de tela (Ruling P7): a
 * região viva é uma palavra de estado visualmente oculta ("Atualizando ao vivo", "Reconectando",
 * "Sem atualização ao vivo"), anunciada só quando o estado muda; a linha visível com a hora não é
 * região viva, senão cada releitura seria anunciada. O ponto é decorativo.
 */
export function LiveStatus({
  at,
  state,
  compact = false,
  className,
}: {
  at: string;
  state: LiveIndicatorState;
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
      {state !== 'offline' && (
        <span
          aria-hidden="true"
          className={cx(
            'shrink-0 rounded-full',
            state === 'live' ? 'bg-live-dot shadow-live-halo' : 'bg-status-pending-dot',
            compact ? 'size-[7px]' : 'size-2',
          )}
        />
      )}
      <span>{label(state, formatTime(at), compact)}</span>
      <span aria-live="polite" className="sr-only">
        {ANNOUNCED[state]}
      </span>
    </span>
  );
}
