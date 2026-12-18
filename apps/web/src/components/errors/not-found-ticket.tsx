import { CurrentPath } from './current-path';
import { ErrorTicket } from './error-ticket';

/**
 * 404 de um endereço qualquer. O protótipo só desenha "Reserva não encontrada" (o detalhe usa esse
 * texto); aqui o título e o texto falam de página, com o mesmo cartão, cores e ações do tweak 404.
 */
export function NotFoundTicket() {
  return (
    <ErrorTicket
      kind="404"
      title="Página não encontrada"
      body="Não existe página nesse endereço, ou ele está incompleto. Confira o link ou volte para a lista de reservas."
      requested={<CurrentPath />}
      actions={[{ kind: 'link', label: 'Voltar às reservas', href: '/reservations' }]}
    />
  );
}
