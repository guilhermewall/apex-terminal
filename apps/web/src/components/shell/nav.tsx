import Link from 'next/link';
import { logoutAction } from '@/app/(app)/logout-action';
import { Logo } from '@/components/brand/logo';
import { LogoutIcon } from './nav-icons';
import { navItemsFor } from './nav-items';
import { NavLink } from './nav-link';
import { type ShellUser, initialsOf, roleLabel } from './user-identity';

/**
 * Menu lateral do desktop (Reservations.dc.html:29-44): 236px, branco, fio à direita, 28/18 de
 * respiro e 28 entre blocos. Logo → Home pública, itens por papel e, no pé, a área do usuário com
 * "Sair" (Server Action num form: funciona sem JavaScript). Some abaixo de md: no celular cada
 * tela tem o próprio header navy (MobileList, MobileDetail, MobileError).
 */
export function SideNav({ user }: { user: ShellUser }) {
  return (
    <nav
      aria-label="Principal"
      className="hidden w-[236px] shrink-0 flex-col gap-7 border-r border-border bg-surface px-[18px] py-7 md:flex"
    >
      <Link
        href="/"
        aria-label="Apex Terminal, início público"
        className="flex items-center px-2.5 text-navy no-underline [&_span]:leading-[normal]"
      >
        <Logo variant="dark" size="md" />
      </Link>
      <div className="flex grow flex-col gap-1">
        {navItemsFor(user.role).map((item) => (
          <NavLink key={item.href} item={item} />
        ))}
      </div>
      <div className="flex items-center gap-2.5 border-t border-border px-2.5 pt-3.5">
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-navy text-[13px] font-semibold text-white"
        >
          {initialsOf(user.name)}
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-sm/[normal] font-medium [overflow-wrap:anywhere]">{user.name}</span>
          <span className="text-xs/[normal] text-ink-secondary">{roleLabel(user.role)}</span>
        </div>
        <form action={logoutAction} className="ml-auto">
          <button
            type="submit"
            aria-label="Sair"
            className="flex size-11 cursor-pointer items-center justify-center border-0 bg-transparent text-ink-secondary hover:text-navy-hover"
          >
            <LogoutIcon />
          </button>
        </form>
      </div>
    </nav>
  );
}
