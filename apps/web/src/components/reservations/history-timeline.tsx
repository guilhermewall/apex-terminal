import { cx } from '@/components/ui/cx';
import type { HistoryItem } from '@/lib/reservations/detail';
import type { StatusTone } from '@/lib/reservations/status';
import { STATUS_DOT_CLASS } from './status-badge';

/** Halo de 4px na cor de fundo do status em volta do ponto (Detail.dc.html, `h.dot`). */
const HALO: Record<StatusTone, string> = {
  pending: 'shadow-[0_0_0_4px_var(--color-status-pending-bg)]',
  confirmed: 'shadow-[0_0_0_4px_var(--color-status-confirmed-bg)]',
  'checked-in': 'shadow-[0_0_0_4px_var(--color-status-checked-in-bg)]',
  completed: 'shadow-[0_0_0_4px_var(--color-status-completed-bg)]',
  cancelled: 'shadow-[0_0_0_4px_var(--color-status-cancelled-bg)]',
};

function Dot({ tone, size }: { tone: StatusTone; size: 'desktop' | 'mobile' }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        'shrink-0 rounded-full',
        size === 'desktop' ? 'mt-[5px] size-3' : 'mt-1.5 size-2.5',
        STATUS_DOT_CLASS[tone],
        HALO[tone],
      )}
    />
  );
}

/**
 * Linha do tempo de status do Detalhe, da mais recente para a mais antiga.
 * - desktop (Detail.dc.html:89-96): ponto 12 com halo, fio de 2px ligando ao próximo (some no
 *   último), 14 entre ponto e texto, 20 entre itens; título 500, quem e quando 13px, motivo 14px.
 * - mobile (MobileDetail.dc.html:70-74): ponto 10, sem fio, 12 entre itens, título 15px.
 * O título é o do protótipo ("Confirmada"); a transição completa vai para o leitor de tela.
 */
export function HistoryTimeline({
  items,
  variant,
}: {
  items: HistoryItem[] | null;
  variant: 'desktop' | 'mobile';
}) {
  if (items === null) {
    return (
      <p className="m-0 text-sm text-ink-secondary">Não foi possível carregar o histórico agora.</p>
    );
  }
  if (items.length === 0) {
    return <p className="m-0 text-sm text-ink-secondary">Nenhuma mudança registrada.</p>;
  }

  if (variant === 'mobile') {
    return (
      <ol className="m-0 flex list-none flex-col gap-3 p-0">
        {items.map((item) => (
          <li key={item.id} className="flex items-start gap-3">
            <Dot tone={item.tone} size="mobile" />
            <div className="flex min-w-0 flex-col gap-0.5">
              <Title item={item} className="text-[15px] font-medium" />
              <span className="text-[13px] text-ink-secondary">{item.meta}</span>
              {item.reason && <span className="text-sm text-ink-tertiary">{item.reason}</span>}
            </div>
          </li>
        ))}
      </ol>
    );
  }

  return (
    <ol className="m-0 flex list-none flex-col p-0">
      {items.map((item, index) => (
        <li key={item.id} className="flex gap-3.5">
          <div className="flex flex-col items-center">
            <Dot tone={item.tone} size="desktop" />
            <span
              aria-hidden="true"
              data-history-line
              className={cx(
                'mt-1.5 w-0.5 grow',
                index === items.length - 1 ? 'bg-transparent' : 'bg-border',
              )}
            />
          </div>
          <div className="flex min-w-0 flex-col gap-[3px] pb-5">
            <Title item={item} className="font-medium" />
            <span className="text-[13px] text-ink-secondary">{item.meta}</span>
            {item.reason && <span className="text-sm text-ink-tertiary">{item.reason}</span>}
          </div>
        </li>
      ))}
    </ol>
  );
}

function Title({ item, className }: { item: HistoryItem; className: string }) {
  return (
    <span className={className}>
      {item.title}
      {item.transition && <span className="sr-only"> ({item.transition})</span>}
    </span>
  );
}
