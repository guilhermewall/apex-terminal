'use client';

import type { ReservationResponse, Role } from '@apex/contracts';
import { unstable_rethrow } from 'next/navigation';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useOptimistic,
  useRef,
  useState,
} from 'react';
import { useFormStatus } from 'react-dom';
import { LiveUpdates } from '@/components/realtime/live-updates';
import { Banner } from '@/components/ui/banner';
import { Button, type ButtonProps } from '@/components/ui/button';
import { cx } from '@/components/ui/cx';
import {
  type ActionResult,
  type cancelDialogCopy,
  type DetailBanner,
  showActionBar,
} from '@/lib/reservations/detail';
import { type ReservationActions, reservationActions } from '@/lib/reservations/actions-policy';
import { checkInAction, completeAction, confirmAction } from './actions';
import { CancelDialog } from './cancel-dialog';

/**
 * O que a faixa de ações precisa da reserva. Nada de passageiro: só o necessário para a política
 * (papel, status, isExpired, horário) e os textos do diálogo. Nunca token.
 */
export type ActionTarget = Pick<ReservationResponse, 'id' | 'code' | 'status' | 'isExpired'> & {
  role: Role;
  slot: Pick<ReservationResponse['slot'], 'startsAt' | 'endsAt'>;
  dialog: ReturnType<typeof cancelDialogCopy>;
};

type Ctx = {
  target: ActionTarget;
  actions: ReservationActions;
  banner: DetailBanner | undefined;
  /** Alguma ação em andamento: as outras ficam desabilitadas (nada de duas transições juntas). */
  busy: boolean;
  run: (action: () => Promise<ActionResult>) => Promise<ActionResult | undefined>;
  openCancel: () => void;
};

const DetailActionsContext = createContext<Ctx | null>(null);

function useDetailActions(): Ctx {
  const ctx = useContext(DetailActionsContext);
  if (!ctx) throw new Error('Use dentro de <DetailActionsProvider>.');
  return ctx;
}

const NOW_TICK_MS = 30_000;

/**
 * "Agora" para a política de ações: no 1º render é o instante do servidor (o HTML hidrata igual);
 * depois, o relógio do navegador a cada 30 s. Assim "Faltam 2 h 40 min" anda e o cancelar fecha
 * sozinho às 4 h do início com a página aberta. A API continua sendo quem decide.
 */
function useNow(serverNow: string): Date {
  const [now, setNow] = useState(() => new Date(serverNow));
  useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), NOW_TICK_MS);
    return () => clearInterval(timer);
  }, []);
  return now;
}

const NETWORK_BANNER: DetailBanner = {
  tone: 'error',
  title: 'Não foi possível falar com o servidor.',
  detail: 'Tente de novo em alguns segundos.',
};

/**
 * Tempo real do Detalhe (Plano 4): relê quando ESTA reserva muda (outra pessoa confirmou,
 * cancelou...), sem indicador. Fica no provedor, fora do limite que remonta a cada resposta. O
 * refresh espera enquanto uma ação desta tela está no ar (`busy`): a resposta da Server Action já
 * traz a página relida, e duas releituras juntas brigariam. O diálogo de cancelamento aberto também
 * adia (regra do `LiveUpdates`).
 */
export function DetailLiveUpdates() {
  const { target, busy } = useDetailActions();
  return <LiveUpdates match={{ reservationId: target.id }} paused={busy} />;
}

/**
 * Estado das ações do Detalhe, compartilhado pelas duas composições (desktop e celular) e pelo
 * diálogo de cancelamento: o banner do resultado (erro da API ou aviso de recusados) sobrevive à
 * releitura da página, porque o provedor continua montado quando a action revalida e o status muda.
 */
export function DetailActionsProvider({
  target,
  serverNow,
  children,
}: {
  target: ActionTarget;
  serverNow: string;
  children: ReactNode;
}) {
  const now = useNow(serverNow);
  const { role, status, isExpired } = target;
  const { startsAt, endsAt } = target.slot;
  const actions = useMemo(
    () =>
      reservationActions({
        role,
        reservation: { status, isExpired, slot: { id: '', resourceId: '', startsAt, endsAt } },
        now,
      }),
    [role, status, isExpired, startsAt, endsAt, now],
  );
  const [banner, setBanner] = useState<DetailBanner>();
  // Otimista: a ação roda numa transição (form action), e um setState comum só apareceria no fim
  // dela. O valor otimista aparece já e volta a `false` sozinho quando a transição termina.
  const [busy, setBusy] = useOptimistic(false);
  const [cancelOpen, setCancelOpen] = useState(false);

  const run = useCallback(
    async (action: () => Promise<ActionResult>) => {
      setBanner(undefined);
      setBusy(true);
      try {
        const result = await action();
        // Num redirect (sessão expirada) a action não devolve nada: o roteador já está saindo.
        setBanner(result?.banner);
        return result;
      } catch (error) {
        unstable_rethrow(error);
        setBanner(NETWORK_BANNER);
        return undefined;
      }
    },
    [setBusy],
  );

  const value = useMemo<Ctx>(
    () => ({ target, actions, banner, busy, run, openCancel: () => setCancelOpen(true) }),
    [target, actions, banner, busy, run],
  );

  return (
    <DetailActionsContext.Provider value={value}>
      {children}
      <CancelDialog
        open={cancelOpen && actions.cancel.visible}
        onOpenChange={setCancelOpen}
        id={target.id}
        copy={target.dialog}
        run={run}
      />
    </DetailActionsContext.Provider>
  );
}

/**
 * Banner do resultado, no topo do conteúdo (design-tokens: "409 da API em banner no topo"). Erro
 * usa role="alert"; o aviso azul, role="status". Se estiver fora da tela (rodapé do celular,
 * página rolada), rola até ele.
 */
export function ActionFeedback({ className }: { className?: string }) {
  const { banner } = useDetailActions();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!banner || !element || element.offsetParent === null) return;
    if (typeof element.scrollIntoView !== 'function') return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    element.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
  }, [banner]);

  if (!banner) return null;
  return (
    <div ref={ref} className={className}>
      <Banner tone={banner.tone} title={banner.title}>
        {banner.detail}
      </Banner>
    </div>
  );
}

/** Botão de envio de uma ação: `useFormStatus` liga o estado pendente ao próprio form. */
function SubmitButton({ disabled, ...props }: Omit<ButtonProps, 'type' | 'pending'>) {
  const { pending } = useFormStatus();
  const { busy } = useDetailActions();
  return <Button {...props} type="submit" pending={pending} disabled={disabled || busy} />;
}

type TransitionKey = 'confirm' | 'checkIn' | 'complete';

const TRANSITIONS: {
  key: TransitionKey;
  label: string;
  pendingLabel: string;
  action: (id: string) => Promise<ActionResult>;
}[] = [
  {
    key: 'confirm',
    label: 'Confirmar reserva',
    pendingLabel: 'Confirmando…',
    action: confirmAction,
  },
  {
    key: 'checkIn',
    label: 'Fazer check-in',
    pendingLabel: 'Fazendo check-in…',
    action: checkInAction,
  },
  {
    key: 'complete',
    label: 'Concluir atendimento',
    pendingLabel: 'Concluindo…',
    action: completeAction,
  },
];

/**
 * Faixa de ações (o que aparece vem de `reservationActions`, por papel, status e horário).
 * - desktop (Detail.dc.html:64-70): em linha, 48px raio 12; cancelar secundário vermelho; os
 *   motivos de bloqueio em pílula âmbar ao lado.
 * - mobile (MobileDetail.dc.html:79-84): rodapé fixo, "Cancelar" à esquerda e a ação principal
 *   ocupando o resto, 54px raio 14. Os motivos ficam no conteúdo (<BlockedNotes variant="mobile">).
 */
export function ActionBar({ variant }: { variant: 'desktop' | 'mobile' }) {
  const { target, actions, busy, run, openCancel } = useDetailActions();
  if (!showActionBar(target.role, target.status)) return null;
  const mobile = variant === 'mobile';

  const transitions = TRANSITIONS.filter(({ key }) => actions[key].visible).map(
    ({ key, label, pendingLabel, action }) => (
      <form
        key={key}
        action={async () => {
          await run(() => action(target.id));
        }}
        className={mobile ? 'flex min-w-0 flex-1' : 'flex'}
      >
        <SubmitButton
          variant="primary"
          size={mobile ? 'touch' : 'lg'}
          disabled={!actions[key].enabled}
          pendingLabel={pendingLabel}
          className={mobile ? 'w-full min-w-0' : undefined}
        >
          {label}
        </SubmitButton>
      </form>
    ),
  );

  const cancel = actions.cancel.visible && (
    <Button
      variant="danger-secondary"
      size={mobile ? 'touch' : 'lg'}
      disabled={!actions.cancel.enabled || busy}
      onClick={openCancel}
    >
      {mobile ? 'Cancelar' : 'Cancelar reserva'}
    </Button>
  );

  if (mobile) {
    return (
      <div className="sticky bottom-0 z-10 flex shrink-0 gap-2.5 border-t border-border bg-surface px-4 pt-3.5 pb-[max(22px,env(safe-area-inset-bottom))]">
        {cancel}
        {transitions}
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      {transitions}
      {cancel}
      <BlockedNotes variant="desktop" />
    </div>
  );
}

function ClockIcon({ className }: { className?: string }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
      className={className}
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

/**
 * Por que uma ação visível está bloqueada (o `reason` da política, ex.: "Faltam 2 h 40 min para
 * o início. Cancelamentos fecham 4 h antes."). Pílula âmbar no desktop (Detail.dc.html:69);
 * parágrafo âmbar no conteúdo do celular (MobileDetail.dc.html:58).
 */
export function BlockedNotes({ variant }: { variant: 'desktop' | 'mobile' }) {
  const { target, actions } = useDetailActions();
  if (!showActionBar(target.role, target.status)) return null;
  const reasons = (['confirm', 'checkIn', 'complete', 'cancel'] as const)
    .map((key) => actions[key])
    .filter((state) => state.visible && !state.enabled && state.reason)
    .map((state) => state.reason!);
  if (reasons.length === 0) return null;

  return reasons.map((reason) =>
    variant === 'desktop' ? (
      <span
        key={reason}
        className="inline-flex items-center gap-2 rounded-input bg-status-pending-bg px-3.5 py-2.5 text-sm text-status-pending-fg"
      >
        <ClockIcon />
        {reason}
      </span>
    ) : (
      <p
        key={reason}
        className={cx(
          'm-0 flex items-start gap-2 rounded-input-mobile bg-status-pending-bg px-3.5 py-3',
          'text-sm leading-[1.45] text-status-pending-fg',
        )}
      >
        <ClockIcon className="mt-0.5 shrink-0" />
        {reason}
      </p>
    ),
  );
}
