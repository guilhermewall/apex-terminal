import { CurrentPath } from '@/components/errors/current-path';
import { ErrorTicket } from '@/components/errors/error-ticket';

/**
 * Slug que não existe (404 da API): o cartão do tweak 404 (ErrorPage.dc.html), avulso como a
 * página (sem shell), com o endereço pedido no canhoto e a volta para os horários livres.
 */
export default function ResourceNotFound() {
  return (
    <main className="flex min-h-dvh flex-col bg-canvas text-ink">
      <ErrorTicket
        kind="404"
        title="Recurso não encontrado"
        body="Não existe sala, gate, hangar ou serviço nesse endereço. Confira o link ou volte para os horários livres."
        requested={<CurrentPath />}
        actions={[{ kind: 'link', label: 'Ver horários livres', href: '/' }]}
      />
    </main>
  );
}
