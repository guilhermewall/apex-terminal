import { cx } from '@/components/ui/cx';
import {
  BOARD_STATUS_META,
  type BoardBlock,
  type BoardChip,
  type BoardTrack,
  type BoardView,
} from '@/lib/admin/board';
import { PushButton } from './board-click';
import { BoardLegend } from './board-legend';
import { BOARD_TONE_CLASS } from './board-tones';

const AXIS_LABELS = ['06', '09', '12', '15', '18', '21', '24'];

const at = (b: { leftPct: number; widthPct: number }) => ({
  left: `${b.leftPct}%`,
  width: `${b.widthPct}%`,
});

/**
 * "Mapa do dia" do desktop (AdminSlots.dc.html:76-107): card branco flutuante (raio 18, 22/24/20),
 * legenda, eixo 06–24 e uma trilha por recurso (coluna de nome de 132px). Server Component: só os
 * botões (blocos e horas vazias) são client, e só reescrevem a URL.
 */
export function SlotBoard({ view }: { view: BoardView }) {
  return (
    <section
      aria-labelledby="tl-h"
      className="flex flex-col gap-3 rounded-modal-sm bg-surface px-6 pt-[22px] pb-5 shadow-floating"
    >
      <div className="flex flex-col gap-2.5">
        <h2 id="tl-h" className="m-0 text-xl font-semibold">
          Mapa do dia
        </h2>
        <BoardLegend variant="desktop" />
      </div>
      <div className="mt-1 grid grid-cols-[132px_minmax(0,1fr)] items-end text-xs text-ink-secondary tabular-nums">
        <span />
        <div className="flex justify-between">
          {AXIS_LABELS.map((label) => (
            <span key={label}>{label}</span>
          ))}
        </div>
      </div>
      {view.tracks.map((track) => (
        <Track key={track.resourceId} track={track} />
      ))}
    </section>
  );
}

/** Uma trilha (AdminSlots.dc.html:93-105): 18 horas clicáveis por baixo, blocos por cima. */
function Track({ track }: { track: BoardTrack }) {
  return (
    <div className="grid grid-cols-[132px_minmax(0,1fr)] items-center">
      <span
        className={cx(
          'pr-2.5 text-sm',
          track.focused ? 'font-semibold text-navy' : 'text-ink-tertiary',
        )}
      >
        {track.name}
      </span>
      <div className="relative h-10 overflow-hidden rounded-input bg-canvas">
        <div className="grid h-full grid-cols-18">
          {track.cells.map((cell) => (
            <PushButton
              key={cell.hour}
              href={cell.href}
              aria-label={cell.aria}
              className={cx(
                'm-0 h-10 cursor-copy border-r bg-transparent p-0 hover:bg-navy/6',
                cell.strongLine ? 'border-grid-line-strong' : 'border-grid-line',
              )}
            />
          ))}
        </div>
        {track.blocks.map((block) => (
          <PushButton
            key={block.id}
            href={block.href}
            aria-label={block.aria}
            aria-pressed={block.selected}
            style={at(block)}
            className={cx(
              'absolute top-1 bottom-1 box-border cursor-pointer rounded-[7px] border p-0 text-xs font-bold',
              BOARD_TONE_CLASS[BOARD_STATUS_META[block.status].tone].block,
              block.selected
                ? 'z-[3] shadow-selected-ring'
                : cx('z-[1]', block.conflict && 'shadow-slot-conflict'),
            )}
          >
            {block.label}
          </PushButton>
        ))}
        {track.proposal && (
          // A proposta não é clicável (pointer-events: none no protótipo, :291); é uma imagem com
          // nome para o leitor de tela, não um botão fora da ordem de foco.
          <div
            role="img"
            aria-label={track.proposal.aria}
            style={at(track.proposal)}
            className={cx(
              'pointer-events-none absolute top-0.5 bottom-0.5 z-[2] box-border rounded-lg border-[1.5px] border-dashed shadow-selected-ring',
              track.proposal.valid
                ? 'border-slot-proposed-ok bg-status-checked-in-bg/75'
                : 'border-slot-proposed-conflict bg-status-cancelled-bg/75',
            )}
          />
        )}
      </div>
    </div>
  );
}

/**
 * Chips "Recurso" do celular (MobileAdminSlots.dc.html:44-48,231-232): escolher um troca o
 * recurso da lista e fecha a seleção. 40px de altura, alvo estendido a 44.
 */
export function ResourceChips({ chips }: { chips: BoardChip[] }) {
  return (
    <div
      role="group"
      aria-label="Recurso"
      className="scrollbar-none flex shrink-0 gap-1.5 overflow-x-auto px-4 pt-3.5 pb-2"
    >
      {chips.map((chip) => (
        <PushButton
          key={chip.resourceId}
          href={chip.href}
          aria-pressed={chip.on}
          className={cx(
            'relative min-h-10 shrink-0 cursor-pointer rounded-chip border px-3.5 text-sm whitespace-nowrap before:absolute before:inset-x-0 before:-inset-y-0.5',
            chip.on
              ? 'border-navy bg-navy text-white'
              : 'border-border-input bg-surface text-ink-tertiary',
          )}
        >
          {chip.name}
        </PushButton>
      ))}
    </div>
  );
}

type Focus = NonNullable<BoardView['focus']>;

/**
 * Resumo do recurso em foco no celular (MobileAdminSlots.dc.html:50-64): "{nome}, N slots", mini
 * trilha 06–24 decorativa (aria-hidden; a lista abaixo diz tudo) e a legenda.
 */
export function MobileBoardSummary({ focus }: { focus: Focus }) {
  const count = focus.items.length;
  return (
    <div className="flex flex-col gap-2 rounded-card bg-surface p-3.5 shadow-list-card">
      <h2 className="m-0 text-[17px] font-semibold">
        {focus.name}, {count} {count === 1 ? 'slot' : 'slots'}
      </h2>
      <div
        data-mini-track
        aria-hidden="true"
        className="mini-track-grid relative h-[22px] rounded-md"
      >
        {focus.blocks.map((block) => (
          <MiniBlock key={block.id} block={block} />
        ))}
      </div>
      <div
        aria-hidden="true"
        className="flex justify-between text-[11px] text-ink-secondary tabular-nums"
      >
        {AXIS_LABELS.map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>
      <BoardLegend variant="mobile" />
    </div>
  );
}

function MiniBlock({ block }: { block: BoardBlock }) {
  return (
    <span
      style={at(block)}
      className={cx(
        'absolute top-[3px] bottom-[3px] box-border rounded border',
        BOARD_TONE_CLASS[BOARD_STATUS_META[block.status].tone].block,
        block.selected && 'z-[1] shadow-selected-ring-sm',
      )}
    />
  );
}
