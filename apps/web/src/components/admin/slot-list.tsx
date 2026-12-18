import { cx } from '@/components/ui/cx';
import { BOARD_STATUS_META, type BoardView } from '@/lib/admin/board';
import { PushButton } from './board-click';
import { BOARD_TONE_CLASS } from './board-tones';

type Focus = NonNullable<BoardView['focus']>;

const TIME = 'text-[17px] font-bold tracking-[-0.02em] text-navy tabular-nums';
const TH =
  'border-b border-border bg-surface-muted p-3 text-left text-[13px] font-medium text-ink-secondary';
const TD = 'border-b border-grid-line px-3 py-2.5 align-middle group-last:border-b-0';

/**
 * Lista do recurso em foco no desktop (AdminSlots.dc.html:108-123, `.t` :16-21): "Slots de
 * {recurso} em 17 dez", Início/Fim em 17px 700 navy, selo da situação e "Ver". A linha do slot
 * selecionado ganha o fundo #F9F5EC.
 */
export function SlotList({ focus, dayShort }: { focus: Focus; dayShort: string }) {
  return (
    <section
      aria-labelledby="ls-h"
      className="overflow-hidden rounded-modal-sm border border-border bg-surface"
    >
      <h2 id="ls-h" className="m-0 px-6 py-[18px] text-lg font-semibold">
        Slots de {focus.name} em {dayShort}
      </h2>
      <table
        aria-labelledby="ls-h"
        className="w-full border-separate border-spacing-0 overflow-clip text-sm"
      >
        <thead>
          <tr>
            <th scope="col" className={cx(TH, 'w-[18%] pl-6')}>
              Início
            </th>
            <th scope="col" className={cx(TH, 'w-[18%]')}>
              Fim
            </th>
            <th scope="col" className={cx(TH, 'w-[48%]')}>
              Situação
            </th>
            <th scope="col" className={cx(TH, 'w-[16%] pr-6')}>
              <span className="sr-only">Ações</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {focus.items.length === 0 && (
            <tr className="group">
              <td colSpan={4} className={cx(TD, 'pr-6 pl-6 text-ink-secondary')}>
                Nenhum slot neste recurso.
              </td>
            </tr>
          )}
          {focus.items.map((item) => (
            <tr key={item.id} className={cx('group', item.selected && 'bg-surface-selected')}>
              <td className={cx(TD, 'pl-6')}>
                <span className={TIME}>{item.start}</span>
              </td>
              <td className={TD}>
                <span className={TIME}>{item.end}</span>
              </td>
              <td className={TD}>
                <span
                  className={cx(
                    'inline-flex rounded-chip px-[11px] py-[5px] text-[13px] font-medium',
                    BOARD_TONE_CLASS[BOARD_STATUS_META[item.status].tone].badge,
                  )}
                >
                  {item.state}
                </span>
              </td>
              <td className={cx(TD, 'pr-6 text-right')}>
                <PushButton
                  href={item.href}
                  aria-label={item.verAria}
                  className="relative min-h-10 cursor-pointer rounded-input border border-border-input bg-surface px-3.5 text-sm text-navy before:absolute before:inset-x-0 before:-inset-y-0.5"
                >
                  Ver
                </PushButton>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/**
 * Cartões do recurso em foco no celular (MobileAdminSlots.dc.html:65-74,234-243): faixa de 6px na
 * cor do estado, horário com a seta latão, subtítulo e selo; o selecionado ganha o anel latão.
 * Tocar abre a folha do slot (Tarefa 7).
 */
export function MobileSlotList({ focus }: { focus: Focus }) {
  return (
    <>
      {focus.items.map((item) => {
        const tone = BOARD_TONE_CLASS[BOARD_STATUS_META[item.status].tone];
        return (
          <PushButton
            key={item.id}
            href={item.href}
            aria-label={item.aria}
            aria-haspopup="dialog"
            className={cx(
              'flex w-full cursor-pointer items-center gap-3 rounded-card border bg-surface py-3.5 pr-3.5 pl-3 text-ink',
              item.selected
                ? 'border-brass shadow-day-selected'
                : 'border-surface shadow-list-card',
            )}
          >
            <span
              aria-hidden="true"
              className={cx(
                'box-border w-1.5 shrink-0 self-stretch rounded-[3px] border',
                tone.block,
              )}
            />
            <span className="flex min-w-0 flex-col gap-1 text-left">
              <span className="flex items-center gap-2 text-[19px] font-bold tracking-[-0.03em] text-navy tabular-nums">
                {item.start}
                <svg
                  width="22"
                  height="10"
                  viewBox="0 0 22 10"
                  fill="none"
                  aria-hidden="true"
                  className="text-brass"
                >
                  <path
                    d="M1 5h18M15 1l4 4-4 4"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                {item.end}
              </span>
              {item.mobileSub && (
                <span className="text-[13px] text-ink-secondary">{item.mobileSub}</span>
              )}
            </span>
            <span
              className={cx(
                'ml-auto shrink-0 rounded-chip px-2.5 py-[5px] text-xs font-medium whitespace-nowrap',
                tone.badge,
              )}
            >
              {BOARD_STATUS_META[item.status].label}
            </span>
          </PushButton>
        );
      })}
    </>
  );
}
