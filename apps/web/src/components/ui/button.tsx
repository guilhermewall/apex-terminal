import type { ButtonHTMLAttributes } from 'react';
import { cx } from './cx';

/** Arco girando do estado pendente (mesmo traço dos outros ícones inline). */
function Spinner() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
      className="size-4 animate-spin"
    >
      <path d="M21 12a9 9 0 1 1-6.219-8.56" />
    </svg>
  );
}

/**
 * Botões do protótipo (Detail, NewReservation, ErrorPage, Mobile*). Fonte herdada (16px).
 * - primary: navy, 600 (Confirmar reserva, Criar reserva). Desabilitado: #E1E6EF / #5A6478.
 * - secondary: branco com borda de input, 500 (Voltar às reservas, Manter reserva).
 * - danger: vermelho cheio, 600 (confirmação do diálogo de cancelamento).
 * - danger-secondary: branco, texto #9E2B24 e borda #EBB3AC (Cancelar reserva, Remover slot).
 *   Bloqueado: #F4F6FA / #7C869A com borda #E1E6EF.
 * - ghost: sem fundo nem borda, navy (ações leves).
 */
export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'danger-secondary' | 'ghost';
/**
 * Alturas fixas como no protótipo: sm 44px (ação de banner), md 46px (diálogo), lg 48px (ações do
 * detalhe), xl 50px (erro, criar reserva), touch 54px raio 14 (rodapé e folha no mobile).
 * Responsivos do diálogo (folha abaixo de 640px, modal acima): sheet-lg 54px raio 14 → 46px raio 12
 * (ação principal) e sheet-md 50px raio 14 → 46px raio 12 ("Manter reserva").
 */
export type ButtonSize = 'sm' | 'md' | 'lg' | 'xl' | 'touch' | 'sheet-lg' | 'sheet-md';

const VARIANTS: Record<ButtonVariant, { base: string; disabled: string }> = {
  primary: {
    base: 'border border-transparent bg-navy font-semibold text-white enabled:hover:bg-navy-hover',
    disabled: 'disabled:bg-border disabled:text-ink-secondary',
  },
  secondary: {
    base: 'border border-border-input bg-surface font-medium text-ink enabled:hover:bg-canvas',
    disabled: 'disabled:border-border disabled:bg-canvas disabled:text-ink-disabled',
  },
  danger: {
    base: 'border border-transparent bg-error font-semibold text-white enabled:hover:bg-error-hover',
    disabled: 'disabled:bg-border disabled:text-ink-secondary',
  },
  'danger-secondary': {
    base: 'border border-error-action-border bg-surface font-medium text-error enabled:hover:bg-error-banner-bg',
    disabled: 'disabled:border-border disabled:bg-canvas disabled:text-ink-disabled',
  },
  ghost: {
    base: 'border border-transparent bg-transparent font-medium text-navy enabled:hover:bg-tint',
    disabled: 'disabled:text-ink-disabled',
  },
};

const SIZES: Record<ButtonSize, string> = {
  sm: 'h-11 rounded-input',
  md: 'h-[46px] rounded-button',
  lg: 'h-12 rounded-button',
  xl: 'h-[50px] rounded-button',
  touch: 'h-[54px] rounded-button-mobile',
  'sheet-lg': 'h-[54px] rounded-button-mobile sm:h-[46px] sm:rounded-button',
  'sheet-md': 'h-[50px] rounded-button-mobile sm:h-[46px] sm:rounded-button',
};

/**
 * Respiro horizontal por tamanho e variante, como no protótipo: 22px nas ações cheias; 20px nas
 * secundárias de 50px (ErrorPage "Voltar às reservas", "Entrar com outra conta"); 18px nas
 * secundárias de 54px ("Cancelar" do rodapé do MobileDetail), na ação de banner e no diálogo.
 */
function paddingX(size: ButtonSize, variant: ButtonVariant): string {
  const outlined = variant === 'secondary' || variant === 'danger-secondary';
  switch (size) {
    case 'xl':
      return outlined ? 'px-5' : 'px-[22px]';
    case 'touch':
      return outlined ? 'px-[18px]' : 'px-[22px]';
    case 'lg':
      return 'px-[22px]';
    default:
      return 'px-[18px]';
  }
}

/** As mesmas classes para um `<Link>` com cara de botão (as telas de erro usam `<a>`). */
export function buttonClasses({
  variant = 'primary',
  size = 'lg',
  pending = false,
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Em envio o botão fica desabilitado mas mantém a cor: está trabalhando, não indisponível. */
  pending?: boolean;
  className?: string;
} = {}): string {
  return cx(
    'inline-flex items-center justify-center gap-2 text-base leading-none whitespace-nowrap no-underline transition-colors',
    pending ? 'cursor-wait' : 'cursor-pointer disabled:cursor-not-allowed',
    VARIANTS[variant].base,
    !pending && VARIANTS[variant].disabled,
    SIZES[size],
    paddingX(size, variant),
    className,
  );
}

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Envio em andamento: desabilita (evita duplo clique), marca aria-busy e anuncia `pendingLabel`. */
  pending?: boolean;
  pendingLabel?: string;
};

export function Button({
  variant = 'primary',
  size = 'lg',
  pending = false,
  pendingLabel = 'Enviando…',
  type = 'button',
  disabled,
  className,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      className={buttonClasses({ variant, size, pending, className })}
    >
      {pending && <Spinner />}
      {children}
      <span aria-live="polite" className="sr-only">
        {pending ? pendingLabel : ''}
      </span>
    </button>
  );
}
