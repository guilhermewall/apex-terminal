import Link from 'next/link';
import { Logo } from '@/components/brand/logo';

/**
 * Para onde vai o botão da conta nas páginas públicas: visitante (ou token expirado, que
 * `getSession` já trata como sem sessão) entra; quem tem sessão válida volta às reservas.
 */
export function accountLink(signedIn: boolean): { href: string; label: string } {
  return signedIn
    ? { href: '/reservations', label: 'Minhas reservas' }
    : { href: '/login', label: 'Entrar' };
}

/** `.fl` do protótipo (Home.dc.html:39-40): #C7D3E8 15px, alvo de 44px, branco sob o ponteiro. */
const NAV_LINK =
  'hidden min-h-11 items-center px-3 text-[15px] text-link-light no-underline hover:text-white md:inline-flex';

/**
 * Cabeçalho sobre a foto da Home: Home.dc.html:56-66 (desktop, logo 30px e âncoras) e
 * MobileHome.dc.html:41-44 (celular, logo 24px e só o botão). Fica dentro da faixa do hero, que
 * cuida do respiro lateral do desktop (`.wrap`).
 */
export function PublicHeader({ signedIn }: { signedIn: boolean }) {
  const account = accountLink(signedIn);
  return (
    <header className="relative flex items-center justify-between gap-4 px-4 py-3 text-white md:px-0 md:py-6">
      <Link
        href="/"
        aria-label="Apex Terminal, início"
        className="flex min-h-11 items-center text-white no-underline"
      >
        <Logo variant="light" size="sm" className="md:hidden" />
        <span className="hidden md:flex">
          <Logo variant="light" size="lg" />
        </span>
      </Link>
      <nav aria-label="Principal" className="flex flex-wrap items-center gap-2">
        <a href="#recursos" className={NAV_LINK}>
          Recursos
        </a>
        <a href="#duvidas" className={NAV_LINK}>
          Dúvidas
        </a>
        <Link
          href={account.href}
          className="inline-flex h-11 items-center rounded-button bg-white px-[18px] text-[15px] font-semibold text-navy no-underline hover:text-navy-hover md:px-5"
        >
          {account.label}
        </Link>
      </nav>
    </header>
  );
}
