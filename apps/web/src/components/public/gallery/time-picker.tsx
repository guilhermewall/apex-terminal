'use client';

import Link from 'next/link';
import { useState } from 'react';
import { cx } from '@/components/ui/cx';
import type { GalleryTime } from '@/lib/public/gallery';

/** Horário com o destino do CTA já resolvido no servidor (`bookingHref`; VIEWER → null). */
export type PickerTime = GalleryTime & { href: string | null };
export type GalleryAudience = 'visitor' | 'staff' | 'viewer';

const READ_ONLY = 'Seu acesso é só de leitura.';
const NO_FREE = 'Sem horários livres neste dia.';

/**
 * Horários do dia e o botão de reservar (ResourceGallery.dc.html:50-58 e o script em 98-105
 * no desktop; MobileResource.dc.html:48-60 e 71-78 no celular). A seleção é estado do cliente,
 * sem URL: começa no primeiro livre, e o CTA acompanha. O ocupado é um botão desabilitado e
 * riscado ("Já confirmado"), sem dizer de quem é.
 *
 * Os filhos entram direto na coluna do chamador (o `aside` do desktop, com gap de 14px): a grade,
 * o CTA do desktop com a nota do visitante e, abaixo de md, a barra fixa no rodapé com
 * "Continuar com 15:00" (staff) ou "Reservar este horário" (visitante), mais um espaçador para o
 * fim da página não ficar sob ela.
 */
export function TimePicker({
  times,
  audience,
}: {
  times: readonly PickerTime[];
  audience: GalleryAudience;
}) {
  const [selectedId, setSelectedId] = useState(
    () => times.find((time) => time.available)?.slotId ?? null,
  );
  const selected = times.find((time) => time.slotId === selectedId && time.available) ?? null;
  const href = selected?.href ?? null;

  return (
    <>
      {times.length > 0 && (
        <div className="grid grid-cols-2 gap-2">
          {times.map((time) => (
            <TimeButton
              key={time.slotId}
              time={time}
              on={time.slotId === selected?.slotId}
              onPick={() => setSelectedId(time.slotId)}
            />
          ))}
        </div>
      )}
      {!selected && <p className="m-0 text-[14px] text-error">{NO_FREE}</p>}
      {selected && audience === 'viewer' && (
        <p className="m-0 text-[13px] text-ink-secondary md:text-[14px]">{READ_ONLY}</p>
      )}
      {selected && href && (
        <>
          <div className="hidden md:flex md:flex-col md:gap-3.5">
            <Link
              href={href}
              className="flex h-12 items-center justify-center rounded-button bg-navy font-semibold text-white no-underline hover:bg-navy-hover"
            >
              {audience === 'visitor' ? 'Reservar este horário' : `Usar ${selected.start}`}
            </Link>
            {audience === 'visitor' && (
              <span className="text-[13px] leading-[1.45] text-ink-secondary">
                Você entra com a conta do terminal e volta para a reserva das {selected.start}.
              </span>
            )}
          </div>
          {/* Barra do celular (MobileResource.dc.html:57): 14px 20px 22px, fio em cima. */}
          <div aria-hidden="true" className="h-[91px] md:hidden" />
          <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface px-5 pt-3.5 pb-[22px] md:hidden">
            <Link
              href={href}
              className="flex h-[54px] items-center justify-center rounded-button-mobile bg-navy font-semibold text-white no-underline hover:bg-navy-hover"
            >
              {audience === 'visitor' ? 'Reservar este horário' : `Continuar com ${selected.start}`}
            </Link>
          </div>
        </>
      )}
    </>
  );
}

/**
 * Um horário (`s.style` do script): 62px no desktop (10px 12px, horário 17px), 58px no celular
 * (9px 12px, 16px); nota de 12px. Livre: branco com borda de input. Selecionado: navy com o anel
 * latão de 3px. Ocupado: fundo do app, borda tracejada, riscado, sem cursor de clique.
 */
function TimeButton({ time, on, onPick }: { time: PickerTime; on: boolean; onPick: () => void }) {
  const busy = !time.available;
  return (
    <button
      type="button"
      disabled={busy}
      aria-pressed={on}
      onClick={onPick}
      className={cx(
        'flex min-h-[58px] flex-col items-start gap-0.5 rounded-button border px-3 py-[9px] text-left md:min-h-[62px] md:py-2.5',
        busy
          ? 'cursor-not-allowed border-dashed border-border-input bg-canvas text-ink-disabled line-through'
          : on
            ? 'cursor-pointer border-navy bg-navy text-white shadow-slot-selected'
            : 'cursor-pointer border-border-input bg-surface text-ink',
      )}
    >
      <span className="text-[16px] font-semibold tabular-nums md:text-[17px]">{time.label}</span>
      <span className="text-[12px]">
        {busy ? 'Já confirmado' : on ? 'Selecionado' : 'Disponível'}
      </span>
    </button>
  );
}
