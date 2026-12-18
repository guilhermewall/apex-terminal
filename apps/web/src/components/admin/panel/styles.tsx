import type { ReactNode } from 'react';
import { cx } from '@/components/ui/cx';
import type { PanelVariant, PendingRequest } from '@/lib/admin/panel';

/*
 * Classes e pedaços de marcação do painel do admin que os Server Components (os painéis) e os
 * Client Components (formulário e botões das mutações, Tarefa 8) compartilham. Módulo sem diretiva
 * e sem estado: serve aos dois lados sem puxar um painel inteiro para o bundle do navegador.
 */

/** `.in` do protótipo: 48px raio 10 no card (AdminSlots.dc.html:24), 50px raio 12 na folha (Mobile :19). */
export const CONTROL: Record<PanelVariant, string> = {
  aside:
    'box-border h-12 w-full rounded-input border border-border-input bg-surface px-3 text-base text-ink',
  sheet:
    'box-border h-[50px] w-full rounded-input-mobile border border-border-input bg-surface px-3 text-base text-ink',
};

/** `.f`: rótulo 14px 500 sobre o controle, 6px entre eles. */
export function NewSlotField({
  id,
  label,
  children,
}: {
  id: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children}
    </div>
  );
}

/** Nome acessível do Confirmar de um pedido (AdminSlots.dc.html:309). */
export const confirmAria = (q: PendingRequest) => `Confirmar pedido de ${q.name}, ${q.code}`;

/** "Confirmar" do pedido: 44px, raio 12, navy (AdminSlots.dc.html:179; Mobile :135 com 0 14px). */
export function confirmClasses(variant: PanelVariant): string {
  return cx(
    'h-11 shrink-0 cursor-pointer rounded-button border-0 bg-navy font-semibold text-white enabled:hover:bg-navy-hover disabled:cursor-not-allowed disabled:bg-border disabled:text-ink-secondary',
    variant === 'aside' ? 'px-4' : 'px-3.5',
  );
}

/** Rótulo da ação rápida (AdminSlots.dc.html:196-197). */
export const QUICK_ACTION_LABEL = {
  'check-in': 'Fazer check-in',
  complete: 'Concluir atendimento',
} as const;

/**
 * `.pri` e `.sec` do protótipo (AdminSlots.dc.html:32-34: 46px, raio 12, 0 18px;
 * MobileAdminSlots.dc.html:25-26: 50px, raio 14, 0 16px). Altura mínima, texto centrado e quebra
 * permitida, como lá; por isso não o `buttonClasses` (altura fixa, sem quebra).
 */
const ACTION_BASE: Record<PanelVariant, string> = {
  aside:
    'box-border inline-flex min-h-[46px] items-center justify-center rounded-button px-[18px] text-center text-base no-underline',
  sheet:
    'box-border flex min-h-[50px] items-center justify-center rounded-button-mobile px-4 text-center text-base no-underline',
};

export function actionClasses(
  variant: PanelVariant,
  kind: 'primary' | 'secondary' | 'danger',
  className?: string,
): string {
  const tone = {
    primary:
      'cursor-pointer border-0 bg-navy font-semibold text-white hover:bg-navy-hover hover:text-white disabled:cursor-not-allowed disabled:bg-border disabled:text-ink-secondary',
    secondary:
      'cursor-pointer border border-border-input bg-surface font-medium text-navy hover:text-navy-hover disabled:cursor-not-allowed disabled:text-ink-disabled',
    danger:
      'cursor-pointer border border-error-action-border bg-surface font-medium text-error disabled:cursor-not-allowed disabled:border-border disabled:bg-canvas disabled:text-ink-disabled',
  }[kind];
  return cx(ACTION_BASE[variant], tone, className);
}

/** Ids do resultado de uma mutação no painel (erro e aviso), para onde o foco vai depois dela. */
export const feedbackId = (variant: PanelVariant) => `${variant}-panel-feedback`;
export const noticeId = (variant: PanelVariant) => `${variant}-panel-notice`;
