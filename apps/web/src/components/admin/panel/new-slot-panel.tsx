import type { ReactNode } from 'react';
import { cx } from '@/components/ui/cx';
import { type NewPanelModel, PANEL_HEADING_ID, type PanelVariant } from '@/lib/admin/panel';
import { SheetClose } from './panel-sheet';
import { PanelTitle, SheetHandle } from './slot-ticket';

/** `.in` do protótipo: 48px raio 10 no card (AdminSlots.dc.html:24), 50px raio 12 na folha (Mobile :19). */
const CONTROL: Record<PanelVariant, string> = {
  aside:
    'box-border h-12 w-full rounded-input border border-border-input bg-surface px-3 text-base text-ink',
  sheet:
    'box-border h-[50px] w-full rounded-input-mobile border border-border-input bg-surface px-3 text-base text-ink',
};

/** `.f`: rótulo 14px 500 sobre o controle, 6px entre eles. */
function NewSlotField({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children}
    </div>
  );
}

/**
 * Campos do novo slot como a seleção os deixou: recurso, data, início e fim (AdminSlots.dc.html:
 * 131-136; Mobile :86-91). Só leitura nesta tarefa: o recurso e o horário mudam clicando no mapa;
 * a Tarefa 8 troca isto pelo formulário de verdade (select, edição, validação ao digitar com
 * `validateProposal` e as mensagens do protótipo). "Criar slot" fica desabilitado até lá.
 */
export function NewSlotFields({ model, variant }: { model: NewPanelModel; variant: PanelVariant }) {
  const id = (name: string) => `${variant}-ns-${name}`;
  const sheet = variant === 'sheet';
  return (
    <>
      <NewSlotField id={id('r')} label="Recurso">
        <input
          id={id('r')}
          type="text"
          readOnly
          value={model.resourceName ?? ''}
          className={CONTROL[variant]}
        />
      </NewSlotField>
      <NewSlotField id={id('d')} label="Data">
        <input id={id('d')} type="date" readOnly value={model.date} className={CONTROL[variant]} />
      </NewSlotField>
      <div className={cx('grid grid-cols-2', sheet ? 'gap-2.5' : 'gap-3')}>
        <NewSlotField id={id('s')} label="Início">
          <input
            id={id('s')}
            type="time"
            step={900}
            readOnly
            value={model.start}
            className={CONTROL[variant]}
          />
        </NewSlotField>
        <NewSlotField id={id('e')} label="Fim">
          <input
            id={id('e')}
            type="time"
            step={900}
            readOnly
            value={model.end}
            className={CONTROL[variant]}
          />
        </NewSlotField>
      </div>
      <button
        type="button"
        disabled
        className={cx(
          'cursor-not-allowed border-0 bg-border font-semibold text-ink-secondary',
          sheet ? 'h-[54px] rounded-button-mobile' : 'h-[50px] rounded-button',
        )}
      >
        Criar slot
      </button>
    </>
  );
}

/**
 * Painel "Novo slot" (AdminSlots.dc.html:127-143; MobileAdminSlots.dc.html:80-97): o que o clique
 * numa hora vazia (ou o "Novo slot") pré-preencheu. No card: título focável e a frase "Recurso e
 * horário vêm do ponto clicado no mapa."; na folha: alça e título com o "Fechar" ao lado, sem a
 * frase. `children` substitui os campos (o formulário da Tarefa 8); `notice` é o lugar do aviso
 * verde de slot removido (:129), também da Tarefa 8.
 */
export function NewSlotPanel({
  model,
  variant,
  notice,
  children,
}: {
  model: NewPanelModel;
  variant: PanelVariant;
  notice?: ReactNode;
  children?: ReactNode;
}) {
  const sheet = variant === 'sheet';
  const fields = children ?? <NewSlotFields model={model} variant={variant} />;
  if (sheet) {
    return (
      <section
        aria-labelledby={PANEL_HEADING_ID.sheet}
        className="box-border flex flex-col gap-3.5 rounded-t-sheet bg-surface px-[18px] pt-3 pb-[22px]"
      >
        <SheetHandle />
        {notice}
        <div className="flex items-center justify-between">
          <PanelTitle variant="sheet" className="text-[22px] font-semibold tracking-[-0.02em]">
            Novo slot
          </PanelTitle>
          <SheetClose />
        </div>
        {fields}
      </section>
    );
  }
  return (
    <section
      aria-labelledby={PANEL_HEADING_ID.aside}
      className="flex flex-col gap-4 rounded-modal-sm bg-surface p-6"
    >
      {notice}
      <div className="flex flex-col gap-1">
        <PanelTitle variant="aside" className="text-[22px] font-semibold tracking-[-0.015em]">
          Novo slot
        </PanelTitle>
        <span className="text-sm text-ink-secondary">
          Recurso e horário vêm do ponto clicado no mapa.
        </span>
      </div>
      {fields}
    </section>
  );
}
