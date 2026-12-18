import { TicketCard } from '@/components/reservations/ticket-card';
import { Button } from '@/components/ui/button';
import { cx } from '@/components/ui/cx';

export type SummaryData = {
  /** Nome do recurso, ou null antes da escolha. */
  resourceName: string | null;
  /** "3 pessoas de até 16", "1 aeronave", "Serviço, não conta pessoas". */
  detail: string | null;
  /** "17 dez" */
  day: string;
  /** "16:00", ou null sem horário. */
  time: string | null;
  /** Linha do rodapé do celular: "17 dez, 3 pessoas". */
  footerLine: string;
  /** Pessoas acima da capacidade: o botão vira o aviso desabilitado do protótipo. */
  over: boolean;
};

const NOTE = 'A reserva entra como pendente. Um agente confirma o horário antes do embarque.';

/**
 * Resumo do desktop (NewReservation.dc.html:130-145): cartão de embarque horizontal, raio 16, vão
 * 10, picote recuado 18px, contorno de 1px que segue o vão (`outline`). Recurso e pessoas à
 * esquerda, dia e início 32px 700 navy à direita; no canhoto, a nota e o botão de 50px.
 */
export function SummaryTicket({ data, pending }: { data: SummaryData; pending: boolean }) {
  return (
    <TicketCard
      orientation="horizontal"
      shadow="outline"
      radius={16}
      perforationInset={18}
      aria-label="Resumo da reserva"
      head={
        <div className="flex items-end justify-between gap-4 px-6 py-5">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-[13px] text-ink-secondary">Recurso</span>
            <span
              className={cx(
                'text-lg font-semibold',
                data.resourceName === null && 'text-ink-secondary',
              )}
            >
              {data.resourceName ?? 'Escolha um recurso'}
            </span>
            {data.detail && <span className="text-sm text-ink-tertiary">{data.detail}</span>}
          </div>
          <div className="flex shrink-0 flex-col items-end gap-0.5">
            <span className="text-[13px] text-ink-secondary">{data.day}</span>
            <span className="text-[32px] font-bold tracking-[-0.03em] text-navy tabular-nums">
              {data.time ?? '--:--'}
            </span>
          </div>
        </div>
      }
      stub={
        <div className="flex flex-col gap-3.5 px-6 pt-[18px] pb-[22px]">
          <p className="m-0 text-sm leading-[1.5] text-ink-tertiary">{NOTE}</p>
          <SubmitButton
            over={data.over}
            pending={pending}
            size="xl"
            overLabel="Ajuste o número de pessoas"
            className="w-full"
          />
        </div>
      }
    />
  );
}

/**
 * Rodapé fixo do celular (MobileNew.dc.html:74-78): dia e pessoas 12px, início 22px 700 navy, e o
 * botão de 54px raio 14 ("Reduza as pessoas" quando o grupo não cabe).
 */
export function MobileSummaryBar({ data, pending }: { data: SummaryData; pending: boolean }) {
  return (
    <div className="sticky bottom-0 z-10 flex shrink-0 items-center gap-3.5 border-t border-border bg-surface px-4 pt-3 pb-[22px] md:hidden">
      <div className="flex shrink-0 flex-col">
        <span className="text-xs text-ink-secondary">{data.footerLine}</span>
        <span className="text-[22px] leading-[1.1] font-bold tracking-[-0.03em] text-navy tabular-nums">
          {data.time ?? '--:--'}
        </span>
      </div>
      <SubmitButton
        over={data.over}
        pending={pending}
        size="touch"
        overLabel="Reduza as pessoas"
        className="min-w-0 flex-1"
      />
    </div>
  );
}

export const MOBILE_NOTE = NOTE;

function SubmitButton({
  over,
  pending,
  size,
  overLabel,
  className,
}: {
  over: boolean;
  pending: boolean;
  size: 'xl' | 'touch';
  overLabel: string;
  /** Desktop: largura toda (coluna); celular: o resto da linha do rodapé. */
  className: string;
}) {
  if (over) {
    return (
      <Button type="button" size={size} disabled className={className}>
        {overLabel}
      </Button>
    );
  }
  return (
    <Button
      type="submit"
      size={size}
      pending={pending}
      pendingLabel="Criando reserva…"
      className={className}
    >
      Criar reserva
    </Button>
  );
}
