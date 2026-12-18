import { type NewPanelModel, PANEL_HEADING_ID, type PanelVariant } from '@/lib/admin/panel';
import { NewSlotForm } from '../new-slot-form';
import { PanelNotice } from './panel-notice';
import { SheetClose } from './panel-sheet';
import { PanelTitle, SheetHandle } from './slot-ticket';

/**
 * Painel "Novo slot" (AdminSlots.dc.html:127-143; MobileAdminSlots.dc.html:80-97): o que o clique
 * numa hora vazia (ou o "Novo slot") pré-preencheu, no formulário de verdade (`NewSlotForm`). No
 * card: título focável e a frase "Recurso e horário vêm do ponto clicado no mapa."; na folha: alça
 * e título com o "Fechar" ao lado, sem a frase. Depois de remover um slot, a nota verde
 * "Slot das … removido …" vem antes do título (:129; Mobile :84).
 */
export function NewSlotPanel({ model, variant }: { model: NewPanelModel; variant: PanelVariant }) {
  const sheet = variant === 'sheet';
  const fields = <NewSlotForm model={model} variant={variant} />;
  const notice = model.notice && (
    <PanelNotice tone="success" variant={variant}>
      {model.notice}
    </PanelNotice>
  );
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
