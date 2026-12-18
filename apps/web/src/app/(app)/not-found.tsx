import { NotFoundTicket } from '@/components/errors/not-found-ticket';

/** `notFound()` dentro da área autenticada: o 404 aparece dentro do shell. */
export default function AppNotFound() {
  return <NotFoundTicket />;
}
