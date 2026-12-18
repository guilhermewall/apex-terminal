'use client';

import type { LocalDate } from '@apex/contracts';
import { useRouter } from 'next/navigation';
import { DateNav } from '@/components/ui/date-nav';
import { ADMIN_SLOTS_PATH, type BoardSelection, dayHref } from '@/lib/admin/board-query';
import { addDays } from '@/lib/reservations/list-query';

/**
 * Navegação de dia da faixa navy (AdminSlots.dc.html:66-71): ‹ campo "Dia" ›. Trocar de dia larga
 * o slot selecionado (ele é de outro dia) e mantém o novo slot e o recurso em foco (`dayHref`).
 * Limpar o campo volta para hoje.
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
  return (
    <DateNav
      id="sd"
      label="Dia"
      date={date}
      prevHref={dayHref(addDays(date, -1), selection, focusResourceId)}
      nextHref={dayHref(addDays(date, 1), selection, focusResourceId)}
      onNavigate={(value) =>
        router.replace(value ? dayHref(value, selection, focusResourceId) : ADMIN_SLOTS_PATH, {
          scroll: false,
        })
      }
    />
  );
}
