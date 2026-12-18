import { Banner, BannerAction } from '@/components/ui/banner';
import type { PanelModel, PanelVariant, UnavailablePanelModel } from '@/lib/admin/panel';
import { FreePanel } from './free-panel';
import { NewSlotPanel } from './new-slot-panel';
import { PendingPanel } from './pending-panel';
import { ReadOnlyPanel } from './read-only-panel';
import { ReservationPanel } from './reservation-panel';
import { SlotTicket, STUB_BODY } from './slot-ticket';

/**
 * Painel contextual da seleção (Server Component). O mesmo modelo vira o card ao lado do mapa
 * (`aside`, AdminSlots.dc.html:126-205) e o conteúdo da folha do celular (`sheet`,
 * MobileAdminSlots.dc.html:80-161, dentro de `PanelSheet`). As ações de cada painel (Tarefa 8:
 * criar e remover slot, confirmar, check-in, concluir) são Client Components pequenos dentro dele;
 * o resto é marcação do servidor.
 */
export function Panel({ model, variant }: { model: PanelModel; variant: PanelVariant }) {
  switch (model.kind) {
    case 'new':
      return <NewSlotPanel model={model} variant={variant} />;
    case 'free':
      return <FreePanel model={model} variant={variant} />;
    case 'pending':
      return <PendingPanel model={model} variant={variant} />;
    case 'reservation':
      return <ReservationPanel model={model} variant={variant} />;
    case 'readOnly':
      return <ReadOnlyPanel model={model} variant={variant} />;
    case 'unavailable':
      return <UnavailablePanel model={model} variant={variant} />;
  }
}

/**
 * Os dados do painel não vieram (rede, 5xx, reserva sumida): o cabeçalho do slot (do board) e o
 * banner de erro com a ação de reler a mesma seleção. O mapa ao lado continua de pé.
 */
function UnavailablePanel({
  model,
  variant,
}: {
  model: UnavailablePanelModel;
  variant: PanelVariant;
}) {
  return (
    <SlotTicket header={model.header} variant={variant}>
      <div className={STUB_BODY[variant]}>
        <Banner
          tone="error"
          title={model.title}
          className="flex-wrap px-3.5 py-3"
          action={
            <BannerAction tone="error" href={model.retryHref}>
              {model.retryLabel}
            </BannerAction>
          }
        >
          {model.detail}
        </Banner>
      </div>
    </SlotTicket>
  );
}
