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
 * Horário inválido na URL (fim antes do início) não segue: o outro dia abre sem novo slot.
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
  const params = useSearchParams();
  const live = parseBoardQuery(Object.fromEntries(params.entries()), new Date());
  // Com início ou fim na URL, ela manda (inclusive o horário inválido, que não segue como slot).
  // Numa URL inválida aberta direto, o mapa mostra a janela sugerida e as setas não levam slot.
  const urlHasTimes = params.has('start') || params.has('end');
  const current = selection.kind !== 'slot' && urlHasTimes ? live.selection : selection;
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
