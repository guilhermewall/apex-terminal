import { cx } from './cx';

/**
 * Bloco de carregamento do protótipo (Reservations.dc.html, `.sk`): gradiente #E8ECF3 → #F3F5F9
 * correndo em 1,4 s, raio 6. Decorativo (aria-hidden); quem agrupa marca `aria-busy` e o rótulo.
 * Tamanho e raio por className (ex.: "h-[18px] w-[60px]", "rounded-chip").
 */
export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cx('skeleton', className)} />;
}
