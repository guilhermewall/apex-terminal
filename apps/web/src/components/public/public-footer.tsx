import Link from 'next/link';
import { Logo } from '@/components/brand/logo';
import { accountLink } from './public-header';

const GITHUB_URL = 'https://github.com/guilhermewall/apex-terminal';

/** UI do Swagger da API: `SwaggerModule.setup('docs', …)` em apps/api/src/infra/http/configure-app.ts. */
export function swaggerUrl(apiUrl: string): string {
  return `${apiUrl.replace(/\/+$/, '')}/docs`;
}

/**
 * Links do rodapé: desktop `.fl` (Home.dc.html:39-40, #C7D3E8, branco sob o ponteiro) em linha;
 * celular (MobileHome.dc.html:132-134) #E3EAF6 em coluna. Os dois com alvo de 44px.
 */
const LINK =
  'flex min-h-11 items-center text-[15px] text-on-navy-subtle no-underline hover:text-white md:inline-flex md:text-link-light';

/**
 * Rodapé navy das páginas públicas: Home.dc.html:240-255 (desktop: marca e frase à esquerda,
 * links à direita, `.wrap` de 1144px de conteúdo) e MobileHome.dc.html:129-137 (celular, em
 * coluna). O último link segue o cabeçalho: "Entrar", ou "Minhas reservas" com sessão válida.
 */
export function PublicFooter({ signedIn, apiDocsUrl }: { signedIn: boolean; apiDocsUrl: string }) {
  const account = accountLink(signedIn);
  return (
    <footer className="bg-navy text-white">
      <div className="flex flex-col gap-5 px-4 pt-8 pb-7 md:mx-auto md:max-w-[1240px] md:gap-8 md:px-12 md:pt-14 md:pb-10">
        <div className="flex flex-col gap-5 md:flex-row md:flex-wrap md:items-start md:justify-between md:gap-6">
          <div className="flex flex-col gap-2.5">
            <Logo variant="light" size="footer" className="md:hidden" />
            <span className="hidden md:flex">
              <Logo variant="light" size="footerWide" />
            </span>
            <span className="hidden text-[15px] text-link-light md:block">
              Reservas do terminal de aviação executiva.
            </span>
          </div>
          <nav
            aria-label="Rodapé"
            className="flex flex-col md:flex-row md:flex-wrap md:gap-x-7 md:gap-y-1"
          >
            <a href={GITHUB_URL} className={LINK}>
              GitHub
            </a>
            <a href={apiDocsUrl} className={LINK}>
              Documentação da API (Swagger)
            </a>
            <Link href={account.href} className={LINK}>
              {account.label}
            </Link>
          </nav>
        </div>
        <div className="border-t border-white/16 pt-4 text-[13px] text-link-light md:pt-5 md:text-[14px]">
          © 2026 Guilherme Peixoto, Apex T.
        </div>
      </div>
    </footer>
  );
}
