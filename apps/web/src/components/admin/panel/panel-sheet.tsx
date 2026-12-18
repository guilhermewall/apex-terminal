'use client';

import * as RadixDialog from '@radix-ui/react-dialog';
import { useRouter } from 'next/navigation';
import { type ReactNode, useState, useSyncExternalStore } from 'react';
import { cx } from '@/components/ui/cx';
import { PANEL_HEADING_ID } from '@/lib/admin/panel';
import { takeSheetMutation } from './panel-focus';
import { feedbackId, noticeId } from './styles';

/** Abaixo do `md` do Tailwind (48rem): o celular, onde o painel vira folha. */
const MOBILE_QUERY = '(max-width: 47.99rem)';

function subscribe(onChange: () => void) {
  if (typeof window.matchMedia !== 'function') return () => {};
  const list = window.matchMedia(MOBILE_QUERY);
  list.addEventListener?.('change', onChange);
  return () => list.removeEventListener?.('change', onChange);
}
const isMobileNow = () =>
  typeof window.matchMedia === 'function' && window.matchMedia(MOBILE_QUERY).matches;

/** No servidor e no primeiro render a folha fica fechada; abre depois de hidratar, só no celular. */
function useIsMobile(): boolean {
  return useSyncExternalStore(subscribe, isMobileNow, () => false);
}

/**
 * Folha do slot no celular (MobileAdminSlots.dc.html:80-161), sobre Radix Dialog: véu
 * rgba(15,27,51,.55), sobe de baixo, até 92% da altura, foco preso e Esc fecha. O conteúdo é o
 * painel já renderizado no servidor (`children`, variante `sheet`), que traz o título e o fechar.
 * Fechar (botão, Esc ou toque no véu) faz push para o dia sem seleção: a URL é a única fonte do
 * estado. A folha some na hora; a página nova chega em seguida.
 * No desktop nunca abre: lá o mesmo painel está no card ao lado do mapa.
 * Depois de uma mutação a folha remonta com o resultado: o foco abre nele (erro ou aviso de
 * sucesso), e não no primeiro controle, para o leitor de tela dizer o que aconteceu. O erro do
 * formulário de novo slot só conta como resultado logo depois da mutação (`takeSheetMutation`).
 */
export function PanelSheet({
  open,
  closeHref,
  stateHref,
  children,
}: {
  open: boolean;
  closeHref: string;
  /** O endereço do estado desenhado: a folha sabe se abriu com o resultado de uma mutação. */
  stateHref: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const mobile = useIsMobile();
  // A região remonta a cada resposta, então isto volta a false sozinho na próxima seleção.
  const [dismissed, setDismissed] = useState(false);

  return (
    <RadixDialog.Root
      open={open && mobile && !dismissed}
      onOpenChange={(next) => {
        if (next) return;
        setDismissed(true);
        router.push(closeHref, { scroll: false });
      }}
    >
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-50 flex items-end bg-ink/55 md:hidden">
          <RadixDialog.Content
            aria-describedby={undefined}
            onOpenAutoFocus={(event) => {
              // O erro do formulário só depois de uma mutação: fora disso ele é a validação ao
              // digitar (ex.: trocou o recurso) e o foco fica no primeiro controle.
              // Depois de uma mutação sem banner nem aviso (ex.: criar), o título da folha, como
              // o título do card no desktop (R10); sem mutação, o padrão do Radix.
              // Só logo depois de uma mutação (`takeSheetMutation`): fora disso, um banner ou aviso
              // que ainda esteja na tela não rouba o foco do diálogo.
              const result = takeSheetMutation(stateHref)
                ? (document.getElementById(feedbackId('sheet')) ??
                  document.getElementById(noticeId('sheet')) ??
                  document.getElementById('sheet-ns-err') ??
                  document.getElementById(PANEL_HEADING_ID.sheet))
                : null;
              if (!result) return;
              event.preventDefault();
              result.focus({ preventScroll: true });
            }}
            className="flex max-h-[92dvh] w-full flex-col overflow-y-auto rounded-t-sheet text-ink motion-safe:animate-sheet-in"
          >
            {children}
          </RadixDialog.Content>
        </RadixDialog.Overlay>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}

/** Título da folha (h2 do protótipo, :85 e :106): dá o nome ao diálogo. */
export function SheetTitle({
  id,
  className,
  children,
}: {
  id: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    // Focável por programa: depois de uma mutação a folha abre com o foco nele.
    <RadixDialog.Title id={id} tabIndex={-1} className={cx('m-0 outline-none', className)}>
      {children}
    </RadixDialog.Title>
  );
}

/** "Fechar" da folha: 44px redondo, fundo #F4F6FA, X de 18px (:85 e :105). */
export function SheetClose() {
  return (
    <RadixDialog.Close
      aria-label="Fechar"
      className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-canvas text-ink"
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden="true"
      >
        <path d="M6 6l12 12M18 6L6 18" />
      </svg>
    </RadixDialog.Close>
  );
}
