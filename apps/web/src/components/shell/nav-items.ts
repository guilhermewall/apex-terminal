import type { Role } from '@apex/contracts';

export type NavIcon = 'calendar' | 'plus' | 'grid';
export type NavItem = { href: string; label: string; icon: NavIcon };

const RESERVATIONS: NavItem = { href: '/reservations', label: 'Reservas', icon: 'calendar' };
const NEW_RESERVATION: NavItem = { href: '/reservations/new', label: 'Nova reserva', icon: 'plus' };
/** A tela de slots chega no Plano 3; o item já aponta para ela. */
const SLOTS: NavItem = { href: '/admin/slots', label: 'Slots', icon: 'grid' };

/**
 * Menu lateral por papel (Reservations.dc.html:34-38, design-tokens v3.1): "Reservas" para todos,
 * "Nova reserva" para AGENT e ADMIN (o VIEWER é só leitura) e "Slots" só para ADMIN. Esconder é
 * conveniência: quem garante é a API (403) e o `requireRole` da página.
 */
export function navItemsFor(role: Role): NavItem[] {
  if (role === 'VIEWER') return [RESERVATIONS];
  if (role === 'AGENT') return [RESERVATIONS, NEW_RESERVATION];
  return [RESERVATIONS, NEW_RESERVATION, SLOTS];
}

const within = (base: string, pathname: string) =>
  pathname === base || pathname.startsWith(`${base}/`);

/**
 * Item ativo: o próprio caminho e os de baixo ("Reservas" segue ativo no detalhe, como em
 * Detail.dc.html:32), exceto quando outro item é mais específico ("Nova reserva").
 */
export function isNavItemActive(href: string, pathname: string): boolean {
  if (!within(href, pathname)) return false;
  if (href === RESERVATIONS.href && within(NEW_RESERVATION.href, pathname)) return false;
  return true;
}
