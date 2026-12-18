import type { ReactNode } from 'react';
import { cx } from '@/components/ui/cx';
import type { PanelVariant, PendingPanelModel, PendingRequest } from '@/lib/admin/panel';
import { SlotTicket, STUB_BODY } from './slot-ticket';

/** Nome acessível do Confirmar de um pedido (AdminSlots.dc.html:309). */
export const confirmAria = (q: PendingRequest) => `Confirmar pedido de ${q.name}, ${q.code}`;

/** "Confirmar" do pedido: 44px, raio 12, navy (AdminSlots.dc.html:179; Mobile :135 com 0 14px). */
export function confirmClasses(variant: PanelVariant): string {
  return cx(
    'h-11 shrink-0 cursor-pointer rounded-button border-0 bg-navy font-semibold text-white enabled:hover:bg-navy-hover disabled:cursor-not-allowed disabled:bg-border disabled:text-ink-secondary',
    variant === 'aside' ? 'px-4' : 'px-3.5',
  );
}

/**
 * Slot pendente (AdminSlots.dc.html:172-184; MobileAdminSlots.dc.html:128-140): "N pedidos para
 * este horário", a regra de conflito e um pedido por linha (nome 600, pessoas, código em Geist
 * Mono, "Confirmar"). No card a linha diz também quando o pedido chegou ("4 pessoas, pedido em
 * 16 dez, 18:02"); na folha, só as pessoas, como no protótipo.
 * Confirmar chega na Tarefa 8 por `renderConfirm`; até lá o botão fica desabilitado.
 */
export function PendingPanel({
  model,
  variant,
  renderConfirm,
}: {
  model: PendingPanelModel;
  variant: PanelVariant;
  renderConfirm?: (request: PendingRequest) => ReactNode;
}) {
  const aside = variant === 'aside';
  return (
    <SlotTicket header={model.header} variant={variant}>
      <div className={cx(STUB_BODY[variant], aside ? 'gap-3.5' : 'gap-3')}>
        <div className="flex flex-col gap-1">
          <h3 className={cx('m-0 font-semibold', aside ? 'text-lg' : 'text-[17px]')}>
            {model.title}
          </h3>
          <p className="m-0 text-sm leading-[1.45] text-ink-secondary">
            Cada slot aceita uma reserva confirmada: confirmar um pedido recusa os outros por
            conflito.
          </p>
        </div>
        {model.requests.length > 0 && (
          <ul className={cx('m-0 flex list-none flex-col p-0', aside ? 'gap-2.5' : 'gap-2')}>
            {model.requests.map((q) => (
              <li
                key={q.id}
                className={cx(
                  'flex items-center rounded-[14px] border border-border',
                  aside ? 'gap-3 px-3.5 py-3' : 'gap-2.5 p-3',
                )}
              >
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="font-semibold">{q.name}</span>
                  <RequestLine request={q} variant={variant} />
                  <span className="font-mono text-[13px] text-ink-tertiary">{q.code}</span>
                </div>
                {renderConfirm ? (
                  renderConfirm(q)
                ) : (
                  <button
                    type="button"
                    disabled
                    aria-label={confirmAria(q)}
                    className={confirmClasses(variant)}
                  >
                    Confirmar
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </SlotTicket>
  );
}

/** "{pessoas}, pedido em {quando}" no card; só "{pessoas}" na folha. Serviço não tem pessoas. */
function RequestLine({ request, variant }: { request: PendingRequest; variant: PanelVariant }) {
  const text =
    variant === 'sheet'
      ? request.pax
      : request.pax
        ? `${request.pax}, pedido em ${request.requestedAt}`
        : `Pedido em ${request.requestedAt}`;
  if (!text) return null;
  return <span className="text-[13px] text-ink-secondary">{text}</span>;
}
