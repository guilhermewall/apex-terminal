'use client';

import * as RadixDialog from '@radix-ui/react-dialog';
import type { ReactNode } from 'react';
import { cx } from './cx';

/**
 * Diálogo do protótipo sobre Radix (foco preso, Escape fecha, foco volta ao gatilho).
 * - A partir de 640px: modal de 480px, raio 18, 28px, sombra forte, perto do topo
 *   (Detail.dc.html: véu rgba(15,27,51,.55), 200px do topo numa tela de 1100px).
 * - Abaixo de 640px: folha que sobe de baixo, raio 22 em cima, alça 40×4 (MobileDetail.dc.html).
 */
export function Dialog({
  open,
  onOpenChange,
  trigger,
  title,
  description,
  children,
  className,
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <RadixDialog.Trigger asChild>{trigger}</RadixDialog.Trigger>}
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-50 flex items-end overflow-y-auto bg-ink/55 sm:items-start sm:justify-center sm:px-6 sm:pt-[clamp(24px,18vh,200px)] sm:pb-6">
          <RadixDialog.Content
            className={cx(
              'flex max-h-[92vh] w-full flex-col gap-3.5 overflow-y-auto bg-surface text-ink',
              'rounded-t-sheet px-5 pt-3 pb-6 motion-safe:animate-sheet-in',
              'sm:max-h-none sm:max-w-[480px] sm:gap-4 sm:rounded-modal-sm sm:p-7 sm:shadow-floating-strong sm:motion-safe:animate-dialog-in',
              className,
            )}
            {...(description ? {} : { 'aria-describedby': undefined })}
          >
            <span
              aria-hidden="true"
              className="h-1 w-10 shrink-0 self-center rounded-[2px] bg-border-input sm:hidden"
            />
            <RadixDialog.Title className="m-0 text-[22px] font-semibold tracking-[-0.02em] sm:text-2xl">
              {title}
            </RadixDialog.Title>
            {description && (
              <RadixDialog.Description className="m-0 text-[15px] leading-[1.5] text-ink-tertiary">
                {description}
              </RadixDialog.Description>
            )}
            {children}
          </RadixDialog.Content>
        </RadixDialog.Overlay>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}

/**
 * Ações do diálogo. Na ordem do DOM vem primeiro a ação principal: na folha (mobile) ela fica em
 * cima e as duas ocupam a largura; no modal ficam em linha à direita, com a principal por último.
 */
export function DialogActions({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3.5 sm:flex-row-reverse sm:flex-wrap sm:gap-2.5">
      {children}
    </div>
  );
}

export const DialogClose = RadixDialog.Close;
