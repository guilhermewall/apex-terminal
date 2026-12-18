import type { ReactNode } from 'react';
import { cx } from '@/components/ui/cx';
import { type PanelHeader, PANEL_HEADING_ID, type PanelVariant } from '@/lib/admin/panel';
import { PushButton } from '../board-click';
import { BOARD_TONE_CLASS } from '../board-tones';
import { SheetClose, SheetTitle } from './panel-sheet';

/**
 * Título do painel. No card (desktop) é um h2 com `tabIndex={-1}`, para onde o foco vai depois de
 * uma seleção (R10). Na folha é o título do diálogo (nomeia o `role="dialog"`).
 */
export function PanelTitle({
  variant,
  className,
  children,
}: {
  variant: PanelVariant;
  className: string;
  children: ReactNode;
}) {
  if (variant === 'sheet') {
    return (
      <SheetTitle id={PANEL_HEADING_ID.sheet} className={className}>
        {children}
      </SheetTitle>
    );
  }
  return (
    // Foco só programático (R10): sem o anel padrão do navegador (o latão global exclui -1).
    <h2 id={PANEL_HEADING_ID.aside} tabIndex={-1} className={cx('m-0 outline-none', className)}>
      {children}
    </h2>
  );
}

/** Alça da folha: 40×4, raio 2, #D3DAE6, centrada (MobileAdminSlots.dc.html:83, :104). */
export function SheetHandle() {
  return (
    <span
      aria-hidden="true"
      className="h-1 w-10 shrink-0 self-center rounded-[2px] bg-border-input"
    />
  );
}

/** Selo do status no painel: 5px 11px, 13px 500, sem ponto (AdminSlots.dc.html:307). */
function PanelBadge({ header }: { header: PanelHeader }) {
  return (
    <span
      className={cx(
        'inline-flex items-center rounded-chip px-[11px] py-[5px] text-[13px] font-medium',
        BOARD_TONE_CLASS[header.tone].badge,
      )}
    >
      {header.label}
    </span>
  );
}

const TIME = {
  aside: 'text-[36px] leading-none font-bold tracking-[-0.04em] text-navy tabular-nums',
  sheet: 'text-[32px] leading-none font-bold tracking-[-0.04em] text-navy tabular-nums',
} as const;

/**
 * Cartão de embarque do slot selecionado: o cabeçalho comum (selo, recurso, horário grande com a
 * seta latão) e, depois do picote tracejado, o conteúdo de cada estado (`children`).
 * - card (AdminSlots.dc.html:146-155): metade de cima 22/24/18 com 10 entre linhas, raio 18 nos
 *   quatro cantos externos, "Novo slot" ao lado do selo, picote com 16px de recuo. A sombra é a
 *   do <aside> (drop-shadow, que acompanha o vão).
 * - folha (MobileAdminSlots.dc.html:101-111): 12/18/14 com 8, alça, "Fechar" no lugar do "Novo
 *   slot", raio 22 só em cima (embaixo encosta na borda da tela), picote com 14px de recuo.
 * O vão do picote são as metades `tk-t`/`tk-b` (globals.css), as mesmas do TicketCard; aqui sem o
 * componente porque o canto de baixo da folha é reto e a sombra fica fora do cartão.
 */
export function SlotTicket({
  header,
  variant,
  children,
}: {
  header: PanelHeader;
  variant: PanelVariant;
  children: ReactNode;
}) {
  const sheet = variant === 'sheet';
  return (
    <div className="flex flex-col">
      <div className={cx('tk-t', sheet ? 'rounded-t-sheet' : 'rounded-t-modal-sm')}>
        <div
          className={cx(
            'flex flex-col',
            sheet ? 'gap-2 px-[18px] pt-3 pb-3.5' : 'gap-2.5 px-6 pt-[22px] pb-[18px]',
          )}
        >
          {sheet && <SheetHandle />}
          <div className="flex items-center justify-between gap-2.5">
            <PanelBadge header={header} />
            {sheet ? (
              <SheetClose />
            ) : (
              <PushButton
                href={header.newSlotHref}
                className="relative min-h-10 cursor-pointer rounded-input border border-border-input bg-surface px-3 text-sm text-navy before:absolute before:inset-x-0 before:-inset-y-0.5"
              >
                Novo slot
              </PushButton>
            )}
          </div>
          <PanelTitle
            variant={variant}
            className={cx(
              'font-semibold tracking-[-0.015em]',
              sheet ? 'text-[21px]' : 'text-[22px]',
            )}
          >
            {header.resourceName}
          </PanelTitle>
          <p className={cx('m-0 flex items-center', sheet ? 'gap-2.5' : 'gap-3')}>
            <span className={TIME[variant]}>{header.start}</span>
            <span className="sr-only"> às </span>
            <svg
              width={sheet ? 34 : 40}
              height={sheet ? 12 : 14}
              viewBox="0 0 40 14"
              fill="none"
              aria-hidden="true"
              className="text-brass"
            >
              <path
                d="M2 7h34M31 3l5 4-5 4"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className={TIME[variant]}>{header.end}</span>
          </p>
        </div>
      </div>
      <div className={cx('tk-b', !sheet && 'rounded-b-modal-sm')}>
        <div
          aria-hidden="true"
          className={cx('border-t-2 border-dashed border-border', sheet ? 'mx-3.5' : 'mx-4')}
        />
        {children}
      </div>
    </div>
  );
}

/** Respiro do conteúdo depois do picote: 18/24/24 no card, 16/18/22 na folha. */
export const STUB_BODY: Record<PanelVariant, string> = {
  aside: 'flex flex-col px-6 pt-[18px] pb-6',
  sheet: 'flex flex-col px-[18px] pt-4 pb-[22px]',
};

/** `.dl` do protótipo: duas colunas, dt 13px cinza, dd 15px (AdminSlots :29-31; Mobile :22-24). */
export const DL: Record<PanelVariant, string> = {
  aside: 'm-0 grid grid-cols-2 gap-x-[18px] gap-y-3.5',
  sheet: 'm-0 grid grid-cols-2 gap-x-3.5 gap-y-3',
};
export const DT = 'text-[13px] text-ink-secondary';
export const DD = 'mt-0.5 ml-0 text-[15px]';

/** Linha de ações: lado a lado no card (com quebra), empilhadas na folha. */
export const ACTIONS: Record<PanelVariant, string> = {
  aside: 'flex flex-wrap gap-2.5',
  sheet: 'flex flex-col gap-2.5',
};

/**
 * `.pri` e `.sec` do protótipo (AdminSlots.dc.html:32-34: 46px, raio 12, 0 18px;
 * MobileAdminSlots.dc.html:25-26: 50px, raio 14, 0 16px). Altura mínima, texto centrado e quebra
 * permitida, como lá; por isso não o `buttonClasses` (altura fixa, sem quebra).
 */
const ACTION_BASE: Record<PanelVariant, string> = {
  aside:
    'box-border inline-flex min-h-[46px] items-center justify-center rounded-button px-[18px] text-center text-base no-underline',
  sheet:
    'box-border flex min-h-[50px] items-center justify-center rounded-button-mobile px-4 text-center text-base no-underline',
};

export function actionClasses(
  variant: PanelVariant,
  kind: 'primary' | 'secondary' | 'danger',
  className?: string,
): string {
  const tone = {
    primary:
      'cursor-pointer border-0 bg-navy font-semibold text-white hover:bg-navy-hover hover:text-white disabled:cursor-not-allowed disabled:bg-border disabled:text-ink-secondary',
    secondary:
      'cursor-pointer border border-border-input bg-surface font-medium text-navy hover:text-navy-hover disabled:cursor-not-allowed disabled:text-ink-disabled',
    danger:
      'cursor-pointer border border-error-action-border bg-surface font-medium text-error disabled:cursor-not-allowed disabled:border-border disabled:bg-canvas disabled:text-ink-disabled',
  }[kind];
  return cx(ACTION_BASE[variant], tone, className);
}
