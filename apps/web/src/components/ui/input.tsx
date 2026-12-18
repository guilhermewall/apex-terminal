import type { InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { cx } from './cx';

/**
 * Controles de formulário do protótipo.
 * - `md` (padrão): Nova reserva. Mobile 50px, raio 12, 16px (sem zoom no iOS); a partir de md,
 *   46px, raio 10, 15px (NewReservation.dc.html).
 * - `lg`: Login. 50px, raio 12, 16px, fundo #F7F9FC que vira branco no erro (Main.dc.html).
 * Erro: `aria-invalid` (ligado pelo Field) pinta a borda de #D6483D.
 */
export type ControlSize = 'md' | 'lg';

const BASE =
  'w-full border border-border-input text-ink placeholder:text-ink-secondary aria-[invalid=true]:border-error-border disabled:cursor-not-allowed disabled:bg-canvas disabled:text-ink-disabled';

const CONTROL: Record<ControlSize, string> = {
  md: 'bg-surface h-[50px] rounded-input-mobile px-3.5 text-base md:h-[46px] md:rounded-input md:px-3 md:text-[15px]',
  lg: 'h-[50px] rounded-input-mobile bg-input-muted px-3.5 text-base aria-[invalid=true]:bg-surface',
};

export function controlClasses(size: ControlSize = 'md', className?: string): string {
  return cx(BASE, CONTROL[size], className);
}

export type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> & {
  size?: ControlSize;
  /** Matrícula, documento: Geist Mono como no protótipo. */
  mono?: boolean;
};

export function Input({ size = 'md', mono, className, ...rest }: InputProps) {
  return <input {...rest} className={controlClasses(size, cx(mono && 'font-mono', className))} />;
}

/**
 * - `form` (padrão): Observações da Nova reserva, nos tamanhos de `md`.
 * - `dialog`: Motivo do cancelamento. Raio 10, 10px 12px nos dois desenhos; 16px sem redimensionar
 *   na folha do celular (MobileDetail.dc.html:92), 15px redimensionável no modal (Detail:105),
 *   trocando no mesmo breakpoint do Dialog (sm).
 */
const TEXTAREA = {
  form: 'rounded-input-mobile px-3.5 py-3 text-base resize-none md:rounded-input md:px-3 md:py-2.5 md:text-[15px] md:resize-y',
  dialog: 'rounded-input px-3 py-2.5 text-base resize-none sm:text-[15px] sm:resize-y',
} as const;

export function Textarea({
  variant = 'form',
  className,
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { variant?: keyof typeof TEXTAREA }) {
  return (
    <textarea
      rows={2}
      {...rest}
      className={cx(BASE, 'block bg-surface', TEXTAREA[variant], className)}
    />
  );
}

export function Select({
  className,
  children,
  ...rest
}: Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'>) {
  return (
    <span className="relative block">
      <select {...rest} className={controlClasses('md', cx('appearance-none pr-10', className))}>
        {children}
      </select>
      <svg
        aria-hidden="true"
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-ink-secondary"
      >
        <path d="M6 9l6 6 6-6" />
      </svg>
    </span>
  );
}
