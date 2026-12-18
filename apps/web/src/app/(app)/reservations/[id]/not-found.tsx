import { CurrentPath } from '@/components/errors/current-path';
import { ErrorTicket } from '@/components/errors/error-ticket';

/**
 * Reserva inexistente (404 da API ou id que não é UUID): o tweak 404 do protótipo, "Reserva não
 * encontrada" (ErrorPage.dc.html:68, MobileError.dc.html:55), dentro do shell. O canhoto mostra o
 * endereço pedido (o protótipo mostra o código; aqui o pedido é o id da URL).
 */
export default function ReservationNotFound() {
  return (
    <ErrorTicket
      kind="404"
      requested={<CurrentPath />}
      actions={[{ kind: 'link', label: 'Voltar às reservas', href: '/reservations' }]}
    />
  );
}
