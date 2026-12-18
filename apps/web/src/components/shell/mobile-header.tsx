import Link from 'next/link';
import type { ReactNode } from 'react';
import { Logo } from '@/components/brand/logo';
import { cx } from '@/components/ui/cx';
import { UserMenu } from './user-menu';
import type { ShellUser } from './user-identity';

/**
 * Header navy do celular (MobileList.dc.html:20-29): 12/20 de respiro, 14 entre linhas; linha de
 * cima com o logo (só "apex", 24px, → Home pública) e o avatar com o menu da conta. `children` é o
 * resto do header da tela (título, "Ao vivo"); o respiro de baixo (58px na listagem, onde a faixa
 * de dias sobe −44px) vem em `className`. Só abaixo de md: no desktop o menu lateral faz esse papel.
 * Cada tela o inclui: MobileDetail e MobileError têm outro topo (foto, link "Reservas").
 */
export function MobileHeader({
  user,
  className,
  children,
}: {
  user: ShellUser;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <header
      className={cx(
        'flex shrink-0 flex-col gap-3.5 bg-navy px-5 pt-3 text-white md:hidden',
        className,
      )}
    >
      <div className="flex items-center justify-between">
        <Link
          href="/"
          aria-label="Apex Terminal, início público"
          className="flex min-h-11 items-center text-white no-underline"
        >
          <Logo variant="light" size="sm" terminal={false} />
        </Link>
        <UserMenu user={user} />
      </div>
      {children}
    </header>
  );
}
