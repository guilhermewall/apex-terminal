import type { ReactNode } from 'react';
import { PublicFooter } from './public-footer';

/**
 * Casca das páginas públicas (`app/(public)/layout.tsx`): fundo do app, altura de linha `normal`
 * como no protótipo (o 1.5 do Tailwind deixaria tudo mais alto) e o rodapé navy.
 *
 * O cabeçalho não fica aqui: no protótipo ele mora dentro da faixa da Home, sobre a foto
 * (Home.dc.html:55-66), então cada página o põe na sua faixa com `<PublicHeader>`. A galeria do
 * recurso (Tarefa 5) é um painel próprio, sem esse cabeçalho (ResourceGallery.dc.html).
 */
export function PublicShell({
  children,
  signedIn,
  apiDocsUrl,
}: {
  children: ReactNode;
  signedIn: boolean;
  apiDocsUrl: string;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-canvas leading-[normal] text-ink">
      <div className="flex flex-1 flex-col">{children}</div>
      <PublicFooter signedIn={signedIn} apiDocsUrl={apiDocsUrl} />
    </div>
  );
}
