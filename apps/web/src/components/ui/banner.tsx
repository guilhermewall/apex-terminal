import Link from 'next/link';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cx } from './cx';

export type BannerTone = 'error' | 'warning' | 'info' | 'success';

/**
 * Banners do protótipo.
 * - inline (padrão): 409 no topo da Nova reserva. Raio 14, 16px 20px, ícone 20, alinhado no topo.
 * - `floating`: listagem (erro de rede, sessão expirada). Raio 16, sombra flutuante, ícone 22,
 *   centralizado, quebra a ação para baixo quando falta espaço.
 * Erro usa role="alert" (interrompe); os demais, role="status". O tom nunca vai só na cor:
 * o título diz o que houve.
 */
const TONES: Record<BannerTone, { box: string; action: string; icon: string }> = {
  error: {
    box: 'bg-error-banner-bg border-error-banner-border text-error-banner-fg',
    action: 'bg-error-banner-fg',
    icon: 'M12 7v6M12 16.5h.01',
  },
  warning: {
    box: 'bg-status-pending-bg border-warning-border text-status-pending-fg',
    action: 'bg-status-pending-fg',
    icon: 'M12 7v5l3 2',
  },
  info: {
    box: 'bg-status-confirmed-bg border-transparent text-status-confirmed-fg',
    action: 'bg-status-confirmed-fg',
    icon: 'M12 11v5M12 7.5h.01',
  },
  success: {
    box: 'bg-status-checked-in-bg border-transparent text-status-checked-in-fg',
    action: 'bg-status-checked-in-fg',
    icon: 'M8.5 12.5l2.5 2.5 4.5-5',
  },
};

function BannerIcon({ tone, size }: { tone: BannerTone; size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
      className="shrink-0"
    >
      <circle cx="12" cy="12" r="9" />
      <path d={TONES[tone].icon} />
    </svg>
  );
}

export function Banner({
  tone,
  title,
  children,
  action,
  icon,
  floating = false,
  className,
}: {
  tone: BannerTone;
  title: ReactNode;
  children?: ReactNode;
  /** Ex.: <BannerAction tone="error">Tentar novamente</BannerAction>. */
  action?: ReactNode;
  /** Troca o ícone padrão do tom (ex.: wifi cortado no erro de rede da listagem). */
  icon?: ReactNode;
  floating?: boolean;
  className?: string;
}) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      data-tone={tone}
      className={cx(
        'flex border px-5 py-4',
        floating
          ? 'flex-wrap items-center gap-4 rounded-card shadow-floating'
          : 'items-start gap-3.5 rounded-banner',
        TONES[tone].box,
        className,
      )}
    >
      <span className={cx('flex', !floating && 'mt-0.5')}>
        {icon ?? <BannerIcon tone={tone} size={floating ? 22 : 20} />}
      </span>
      <div
        className={cx('flex min-w-0 flex-col gap-0.5', floating ? 'flex-[1_1_280px]' : 'flex-1')}
      >
        <strong className="font-semibold">{title}</strong>
        {children && <span className="text-sm">{children}</span>}
      </div>
      {action}
    </div>
  );
}

type BannerActionProps = { tone: BannerTone; children: ReactNode; className?: string } & (
  | ({ href: string } & { onClick?: never; type?: never })
  | ({ href?: undefined } & ButtonHTMLAttributes<HTMLButtonElement>)
);

/** Ação do banner: 44px, raio 10, fundo na cor do texto do tom (Reservations.dc.html). */
export function BannerAction({ tone, href, className, children, ...rest }: BannerActionProps) {
  const classes = cx(
    'inline-flex min-h-11 shrink-0 cursor-pointer items-center rounded-input px-[18px] font-medium text-white no-underline',
    TONES[tone].action,
    className,
  );
  if (href !== undefined) {
    return (
      <Link href={href} className={classes}>
        {children}
      </Link>
    );
  }
  const buttonProps = rest as ButtonHTMLAttributes<HTMLButtonElement>;
  return (
    <button type="button" {...buttonProps} className={classes}>
      {children}
    </button>
  );
}
