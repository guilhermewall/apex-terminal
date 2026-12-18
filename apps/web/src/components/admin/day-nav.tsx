'use client';

import type { LocalDate } from '@apex/contracts';
import { useRouter, useSearchParams } from 'next/navigation';
import { DateNav } from '@/components/ui/date-nav';
import {
  ADMIN_SLOTS_PATH,
  type BoardSelection,
  dayHref,
  parseBoardQuery,
} from '@/lib/admin/board-query';
import { addDays } from '@/lib/reservations/list-query';

/**
 * Navegação de dia da faixa navy (AdminSlots.dc.html:66-71): ‹ campo "Dia" ›. Trocar de dia larga
 * o slot selecionado (ele é de outro dia) e mantém o novo slot e o recurso em foco (`dayHref`).
 * Limpar o campo volta para hoje. O horário do novo slot vem da URL atual: o formulário o reescreve
 * sem recarregar a página (`history.replaceState`), e a seleção que o servidor mandou fica velha.
 */
export function DayNav({
  date,
  selection,
  focusResourceId,
}: {
  date: LocalDate;
  selection: BoardSelection;
  focusResourceId: string | null;
}) {
  const router = useRouter();
  const live = parseBoardQuery(Object.fromEntries(useSearchParams().entries()), new Date());
  const current =
    selection.kind !== 'slot' && live.selection.kind === 'new' ? live.selection : selection;
  return (
    <DateNav
      id="sd"
      label="Dia"
      date={date}
      prevHref={dayHref(addDays(date, -1), current, focusResourceId)}
      nextHref={dayHref(addDays(date, 1), current, focusResourceId)}
      onNavigate={(value) =>
        router.replace(value ? dayHref(value, current, focusResourceId) : ADMIN_SLOTS_PATH, {
          scroll: false,
        })
      }
    />
  );
}
