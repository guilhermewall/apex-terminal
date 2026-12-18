'use client';

import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { cx } from '@/components/ui/cx';

/** Ícones do stepper (14px, traço 2.4), os mesmos na Nova reserva e na busca da Home. */
export function MinusIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      aria-hidden="true"
    >
      <path d="M5 12h14" />
    </svg>
  );
}

export function PlusIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      aria-hidden="true"
    >
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

/**
 * Comportamento do "− número +", separado da marcação para a busca da Home (outro desenho, mesmas
 * regras): um passo por vez dentro de min e max, setas do teclado, e o foco passa para o outro
 * botão quando o usado fica desabilitado no limite.
 */
export function usePeopleStep({
  value,
  onChange,
  min,
  max,
}: {
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
}) {
  const decRef = useRef<HTMLButtonElement>(null);
  const incRef = useRef<HTMLButtonElement>(null);

  const canDec = value > min;
  const canInc = value < max;

  function step(delta: 1 | -1) {
    // Um passo por vez, mesmo fora dos limites (ex.: 18 pessoas num recurso de 16 → 17, 16, …):
    // nunca salta para max ou min pulando valores.
    if (delta < 0 ? value <= min : value >= max) return;
    const next = delta < 0 ? Math.max(min, value - 1) : Math.min(max, value + 1);
    onChange(next);
    // O botão usado vai ficar desabilitado: leva o foco para o outro antes do re-render.
    if (delta < 0 && next === min) incRef.current?.focus();
    if (delta > 0 && next === max) decRef.current?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'ArrowUp' || event.key === 'ArrowRight') {
      event.preventDefault();
      step(1);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowLeft') {
      event.preventDefault();
      step(-1);
    }
  }

  return { decRef, incRef, canDec, canInc, step, onKeyDown };
}

/**
 * Campo "Pessoas" (v3): − número +, com input oculto para o formulário.
 *
 * Um só markup para as duas telas, trocado por breakpoint (md = 768px):
 * - mobile (MobileNew.dc.html): caixa branca raio 14 com "Pessoas" 15px 600 e a ajuda dentro,
 *   botões redondos de 44px;
 * - desktop (NewReservation.dc.html): rótulo 14px 500 acima, caixa raio 10 com a ajuda à esquerda,
 *   botões quadrados raio 10 de 44px.
 * A borda é um elemento atrás do grid, para o rótulo poder ficar dentro (mobile) ou fora (desktop)
 * sem duplicar texto nem ids. Os recuos somam 1px da borda aos paddings do protótipo.
 *
 * Teclado: setas para cima/direita aumentam, para baixo/esquerda diminuem, sempre dentro de min e
 * max. Nos limites o botão fica `disabled` e o foco passa para o outro, para não se perder.
 */
export function PeopleStepper({
  value,
  onChange,
  min = 1,
  max,
  name,
  error,
  label = 'Pessoas',
  description = 'Passageiro e acompanhantes',
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max: number;
  /** Nome do input oculto. Sem ele o valor não vai no formulário (quem usa guarda o valor). */
  name?: string;
  /** Mensagem do limite (13px #9E2B24); também pinta a borda de #D6483D. */
  error?: ReactNode;
  label?: string;
  description?: string;
}) {
  const id = useId();
  const labelId = `${id}-label`;
  const errorId = `${id}-error`;
  const { decRef, incRef, canDec, canInc, step, onKeyDown } = usePeopleStep({
    value,
    onChange,
    min,
    max,
  });

  const button =
    'flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border-input bg-surface text-navy enabled:hover:bg-tint disabled:cursor-not-allowed disabled:opacity-40 md:rounded-input';

  return (
    <div className="flex flex-col gap-2 md:gap-1.5">
      <div className="relative grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 md:gap-y-1.5">
        <span
          aria-hidden="true"
          className={cx(
            'pointer-events-none col-span-2 col-start-1 row-span-2 row-start-1 rounded-button-mobile border bg-surface',
            'md:row-span-1 md:row-start-2 md:rounded-input',
            error ? 'border-error-border' : 'border-border md:border-border-input',
          )}
        />
        <span
          id={labelId}
          className="relative col-start-1 row-start-1 pt-[13px] pl-[15px] text-[15px] font-semibold md:col-span-2 md:p-0 md:text-sm md:font-medium"
        >
          {label}
        </span>
        <span className="relative col-start-1 row-start-2 pt-0.5 pb-[13px] pl-[15px] text-[13px] text-ink-secondary md:self-center md:p-0 md:pl-[15px] md:text-sm">
          {description}
        </span>
        <div
          role="group"
          aria-labelledby={labelId}
          aria-describedby={error ? errorId : undefined}
          aria-invalid={error ? true : undefined}
          onKeyDown={onKeyDown}
          className="relative col-start-2 row-span-2 row-start-1 flex items-center gap-3 self-center py-[13px] pr-[15px] md:row-span-1 md:row-start-2 md:gap-2.5 md:p-[7px]"
        >
          <button
            ref={decRef}
            type="button"
            aria-label="Menos uma pessoa"
            disabled={!canDec}
            onClick={() => step(-1)}
            className={button}
          >
            <MinusIcon />
          </button>
          <output
            aria-live="polite"
            className="min-w-[22px] text-center text-lg font-bold tabular-nums md:min-w-6"
          >
            {value}
          </output>
          <button
            ref={incRef}
            type="button"
            aria-label="Mais uma pessoa"
            disabled={!canInc}
            onClick={() => step(1)}
            className={button}
          >
            <PlusIcon />
          </button>
        </div>
      </div>
      {error && (
        <span id={errorId} className="text-[13px] text-error">
          {error}
        </span>
      )}
      {name && <input type="hidden" name={name} value={value} />}
    </div>
  );
}
