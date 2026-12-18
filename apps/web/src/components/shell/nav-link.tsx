'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cx } from '@/components/ui/cx';
import { NavItemIcon } from './nav-icons';
import { type NavItem, isNavItemActive } from './nav-items';

/**
 * Item do menu lateral (Reservations.dc.html:35-37): 44px, respiro 12, raio 10, 14px. Ativo em
 * #EAF0FA / navy 600 com aria-current. Client só para ler o caminho atual (o layout não o recebe).
 */
export function NavLink({ item }: { item: NavItem }) {
  const active = isNavItemActive(item.href, usePathname());
  return (
    <Link
      href={item.href}
      aria-current={active ? 'page' : undefined}
      className={cx(
        'flex min-h-11 items-center gap-2.5 rounded-input px-3 text-sm no-underline hover:text-navy-hover',
        active ? 'bg-tint font-semibold text-navy' : 'text-ink-tertiary',
      )}
    >
      <NavItemIcon icon={item.icon} />
      {item.label}
    </Link>
  );
}
