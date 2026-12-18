import { STATUS_BADGE_CLASS } from '@/components/reservations/status-badge';
import { cx } from '@/components/ui/cx';
import {
  type PanelVariant,
  type PendingPanelModel,
  type PendingRequest,
  selectionKey,
} from '@/lib/admin/panel';
import { ConfirmRequestButton } from '../confirm-request-button';
import { PanelFeedback } from '../panel-feedback';
import { SlotTicket, STUB_BODY } from './slot-ticket';

/**
 * Slot pendente (AdminSlots.dc.html:172-184; MobileAdminSlots.dc.html:128-140): "N pedidos para
 * este horário", a regra de conflito e um pedido por linha (nome 600, pessoas, código em Geist
 * Mono, "Confirmar"). No card a linha diz também quando o pedido chegou ("4 pessoas, pedido em
 * 16 dez, 18:02"); na folha, só as pessoas, como no protótipo.
 * "Confirmar" (Tarefa 8) recusa os outros; a recusa da API (pedido já resolvido por outra pessoa)
 * aparece no topo, no lugar do aviso azul da reserva (o protótipo não desenha esse erro).
 * Pedido vencido (o slot já começou, `isExpired` da API; spec, "Pendentes vencidos"): selo
 * "Expirada" no lugar do "Confirmar", só leitura; com todos vencidos, a regra de conflito vira o
 * aviso de que nada mais pode ser confirmado (`model.note`).
 */
export function PendingPanel({
  model,
  variant,
}: {
  model: PendingPanelModel;
  variant: PanelVariant;
}) {
  const aside = variant === 'aside';
  return (
    <SlotTicket header={model.header} variant={variant}>
      <div className={cx(STUB_BODY[variant], aside ? 'gap-3.5' : 'gap-3')}>
        <PanelFeedback
          selectionKey={selectionKey({ kind: 'slot', slotId: model.slotId })}
          variant={variant}
        />
        <div className="flex flex-col gap-1">
          <h3 className={cx('m-0 font-semibold', aside ? 'text-lg' : 'text-[17px]')}>
            {model.title}
          </h3>
          <p className="m-0 text-sm leading-[1.45] text-ink-secondary">{model.note}</p>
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
                {q.expired ? (
                  <ExpiredBadge />
                ) : (
                  <ConfirmRequestButton model={model} request={q} variant={variant} />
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

/**
 * Selo "Expirada" (spec, "Pendentes vencidos"). O protótipo não o desenha: usa o selo sem ponto da
 * lista do admin (12px, 500, 5px 10px, raio 999) no tom neutro de "Concluída" (#ECEFF4/#3B4559),
 * de algo que não pede mais ação.
 */
function ExpiredBadge() {
  return (
    <span
      className={cx(
        'shrink-0 rounded-chip px-2.5 py-[5px] text-xs font-medium whitespace-nowrap',
        STATUS_BADGE_CLASS.completed,
      )}
    >
      Expirada
    </span>
  );
}
