/**
 * Endereços das rotas do BFF das mutações do painel do admin (Ruling R14). Os ids vão no caminho,
 * como na API; o resto dos campos, no corpo (formulário).
 */
export type PanelEndpoint = { url: string; method: 'POST' | 'DELETE' | 'PATCH' };

export type ReservationStep = 'confirm' | 'check-in' | 'complete';

export const CREATE_SLOT: PanelEndpoint = { url: '/api/admin/slots', method: 'POST' };

export const removeSlotEndpoint = (slotId: string): PanelEndpoint => ({
  url: `/api/admin/slots/${encodeURIComponent(slotId)}`,
  method: 'DELETE',
});

export const reservationStepEndpoint = (
  reservationId: string,
  step: ReservationStep,
): PanelEndpoint => ({
  url: `/api/admin/reservations/${encodeURIComponent(reservationId)}/${step}`,
  method: 'PATCH',
});
