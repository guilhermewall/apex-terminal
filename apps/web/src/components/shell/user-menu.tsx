'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { logoutAction } from '@/app/(app)/logout-action';
import { LogoutIcon } from './nav-icons';
import { type ShellUser, initialsOf, roleLabel } from './user-identity';

/**
 * Avatar do header mobile (MobileList.dc.html:23: alvo 44px, círculo 34px branco com as iniciais
 * em navy 12px 600, rótulo "Conta de Marina Alves, agente"). No protótipo ele só leva à tela de
 * login; aqui abre um menu pequeno com quem está logado e "Sair". O painel não tem desenho no
 * protótipo: usa o card branco (raio 16, sombra flutuante) e os textos da área do usuário do desktop.
 */
/** Papel no rótulo do avatar ("Conta de Marina Alves, agente"); "leitura" sozinho não se lê bem. */
const ACCOUNT_ROLE: Record<ShellUser['role'], string> = {
  AGENT: 'agente',
  ADMIN: 'admin',
  VIEWER: 'acesso de leitura',
};

export function UserMenu({ user }: { user: ShellUser }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const role = roleLabel(user.role);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-label={`Conta de ${user.name}, ${ACCOUNT_ROLE[user.role]}`}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className="flex size-11 cursor-pointer items-center justify-center border-0 bg-transparent"
      >
        <span className="flex size-[34px] items-center justify-center rounded-full bg-surface text-xs font-semibold text-navy">
          {initialsOf(user.name)}
        </span>
      </button>
      {open && (
        <div
          id={panelId}
          className="absolute top-full right-0 z-20 mt-2 flex w-60 flex-col rounded-card bg-surface p-2 text-ink shadow-floating"
        >
          <div className="flex flex-col gap-0.5 px-3 pt-2 pb-3">
            <span className="truncate text-sm font-medium">{user.name}</span>
            <span className="text-xs text-ink-secondary">{role}</span>
          </div>
          <form action={logoutAction} className="flex border-t border-border pt-1">
            <button
              type="submit"
              className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-input border-0 bg-transparent px-3 text-left text-sm text-ink-tertiary hover:bg-canvas hover:text-navy-hover"
            >
              <LogoutIcon />
              Sair
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
