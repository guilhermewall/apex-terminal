'use client';

import { useId, useState } from 'react';
import { cx } from '@/components/ui/cx';

export type FaqItem = { question: string; answer: string };

/**
 * Medidas do protótipo por composição: desktop Home.dc.html:229-232 (botão 72px, 18px, ícone 36px,
 * resposta 16px/1.6 com 56px à direita) e celular MobileHome.dc.html:122-123 (botão 60px, 16px,
 * ícone 32px, resposta 15px/1.55).
 */
const STYLES = {
  desktop: {
    button: 'min-h-[72px] gap-4 px-1 py-4 text-[18px]',
    icon: 'size-9',
    svg: 16,
    answer: 'max-w-[68ch] pr-14 pb-6 pl-1 text-[16px] leading-[1.6]',
  },
  mobile: {
    button: 'min-h-[60px] gap-3 py-3 text-[16px]',
    icon: 'size-8',
    svg: 14,
    answer: 'pb-[18px] text-[15px] leading-[1.55]',
  },
} as const;

/**
 * Acordeão de um item aberto (design-tokens v3, FAQ): começa no primeiro; abrir outro fecha o
 * anterior; clicar no aberto fecha todos. O "+" gira 45° (vira "×") num círculo tint; sem
 * transição com prefers-reduced-motion. A resposta fechada fica no DOM com `hidden`, para o
 * `aria-controls` sempre apontar para um elemento que existe.
 */
export function Faq({
  items,
  variant,
  className,
}: {
  items: readonly FaqItem[];
  variant: keyof typeof STYLES;
  className?: string;
}) {
  const [open, setOpen] = useState(0);
  const id = useId();
  const s = STYLES[variant];

  return (
    <div data-faq={variant} className={cx('flex-col border-t border-border', className)}>
      {items.map((item, index) => {
        const expanded = index === open;
        const answerId = `${id}-answer-${index}`;
        return (
          <div key={item.question} className="border-b border-border">
            <h3 className="m-0">
              <button
                type="button"
                aria-expanded={expanded}
                aria-controls={answerId}
                onClick={() => setOpen(expanded ? -1 : index)}
                className={cx(
                  'flex w-full cursor-pointer items-center justify-between border-0 bg-transparent text-left font-medium text-ink',
                  s.button,
                )}
              >
                {item.question}
                <span
                  data-faq-icon
                  className={cx(
                    'flex shrink-0 items-center justify-center rounded-full text-navy transition-transform duration-200 motion-reduce:transition-none',
                    s.icon,
                    expanded ? 'rotate-45 bg-tint' : 'rotate-0 bg-transparent',
                  )}
                >
                  <svg
                    width={s.svg}
                    height={s.svg}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    aria-hidden="true"
                  >
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                </span>
              </button>
            </h3>
            <div id={answerId} hidden={!expanded}>
              <p className={cx('m-0 text-ink-tertiary', s.answer)}>{item.answer}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
