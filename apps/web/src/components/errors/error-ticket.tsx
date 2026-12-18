import Link from 'next/link';
import type { ReactNode } from 'react';
import { TicketCard } from '@/components/reservations/ticket-card';
import { cx } from '@/components/ui/cx';
import { RetryButton, RetryStatus } from './retry';

/**
 * 404, 403 e rede são os do tweak `tipo` do protótipo. `error` é o erro genérico dos error
 * boundaries: o protótipo não o desenha, então usa o mesmo cartão com texto neutro (sem afirmar
 * que a API caiu, o que o boundary não tem como saber).
 */
export type ErrorKind = '404' | '403' | 'network' | 'error';

/**
 * Ações da tela de erro. Viram dados (e não nós prontos) porque cada uma aparece duas vezes com
 * desenhos diferentes: dentro do cartão no desktop (50px, raio 12) e empilhadas no pé da tela no
 * celular (54/52px, raio 14). A primeira é a principal (navy); as outras, secundárias.
 */
export type ErrorAction =
  | { kind: 'link'; label: string; href: string }
  /** Server Action num form (ex.: "Entrar com outra conta" faz logout e vai ao login). */
  | { kind: 'form'; label: string; action: (formData: FormData) => void | Promise<void> }
  /** "Tentar novamente": `onRetry` (ex.: reset do error boundary) ou, sem ele, recarrega. */
  | { kind: 'retry'; label: string; onRetry?: () => void };

type Copy = {
  code: string;
  title: string;
  /** Texto padrão: o do desktop, com os trechos que o celular omite marcados como `md` only. */
  body: ReactNode;
  metaLabel: string;
  icon: string;
  iconColors: string;
};

/** Uma tela de erro por página: o id do título pode ser fixo (e o componente fica sem hooks). */
const titleId = 'error-ticket-title';

const mdOnly = (text: string) => <span className="hidden md:inline">{text}</span>;

/** Textos, códigos, ícones e cores do tweak `tipo` (ErrorPage.dc.html:67-74, MobileError:54-61). */
const COPY: Record<ErrorKind, Copy> = {
  '404': {
    code: '404',
    title: 'Reserva não encontrada',
    body: (
      <>
        Não existe reserva com esse código, ou o endereço está incompleto. Confira o código no
        e-mail de confirmação{mdOnly(' ou procure na lista do dia')}.
      </>
    ),
    metaLabel: 'Procurado',
    icon: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4M8.5 9.5l5 5M13.5 9.5l-5 5',
    iconColors: 'bg-tint text-navy',
  },
  '403': {
    code: '403',
    title: 'Sem permissão para esta ação',
    body: (
      <>
        Seu acesso é de leitura. Confirmar, fazer check-in, concluir e cancelar
        {mdOnly(' reservas')} ficam com agentes e administradores{mdOnly(' do terminal')}.
      </>
    ),
    metaLabel: 'Ação pedida',
    icon: 'M6 11V8a6 6 0 0 1 12 0v3M5 11h14v10H5zM12 15v2',
    iconColors: 'bg-status-pending-bg text-status-pending-fg',
  },
  network: {
    code: '503',
    title: 'Não foi possível falar com o servidor',
    body: 'A API não respondeu. Nada foi alterado nas suas reservas. Tente de novo em alguns segundos.',
    metaLabel: 'Pedido',
    icon: 'M2 8.5a15 15 0 0 1 20 0M5.5 12a10 10 0 0 1 13 0M9 15.5a5 5 0 0 1 6 0M12 19h.01M3 3l18 18',
    iconColors: 'bg-status-cancelled-bg text-status-cancelled-fg',
  },
  error: {
    code: '500',
    title: 'Algo deu errado',
    body: 'Não foi possível mostrar esta tela. Nada foi alterado nas suas reservas. Tente de novo em alguns segundos.',
    metaLabel: 'Pedido',
    icon: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8v5M12 16h.01',
    iconColors: 'bg-status-cancelled-bg text-status-cancelled-fg',
  },
};

type Layout = 'inline' | 'stacked';

const ACTION_CLASSES: Record<Layout, { base: string; primary: string; secondary: string }> = {
  // ErrorPage.dc.html:51-53: 50px, raio 12; principal 22px de respiro e 600, secundária 20px e 500.
  inline: {
    base: 'inline-flex h-[50px] cursor-pointer items-center justify-center rounded-button text-base no-underline',
    primary: 'border-0 bg-navy px-[22px] font-semibold text-white hover:bg-navy-hover',
    secondary:
      'border border-border-input bg-surface px-5 font-medium text-navy hover:text-navy-hover',
  },
  // MobileError.dc.html:47-49: largura toda, raio 14; principal 54px, secundária 52px.
  stacked: {
    base: 'flex w-full cursor-pointer items-center justify-center rounded-button-mobile text-base no-underline',
    primary: 'h-[54px] border-0 bg-navy font-semibold text-white hover:bg-navy-hover',
    secondary:
      'h-[52px] border border-border-input bg-surface font-medium text-navy hover:text-navy-hover',
  },
};

function ErrorActions({ actions, layout }: { actions: ErrorAction[]; layout: Layout }) {
  return actions.map((action, index) => {
    const styles = ACTION_CLASSES[layout];
    const className = cx(styles.base, index === 0 ? styles.primary : styles.secondary);
    switch (action.kind) {
      case 'link':
        return (
          <Link key={index} href={action.href} className={className}>
            {action.label}
          </Link>
        );
      case 'form':
        return (
          <form key={index} action={action.action} className={layout === 'stacked' ? 'flex' : ''}>
            <button type="submit" className={className}>
              {action.label}
            </button>
          </form>
        );
      case 'retry':
        return (
          <RetryButton
            key={index}
            className={className}
            {...(action.onRetry && { onRetry: action.onRetry })}
          >
            {action.label}
          </RetryButton>
        );
    }
  });
}

/**
 * Tela de erro em cartão de embarque (ErrorPage.dc.html:39-63, MobileError.dc.html:25-51,
 * design-tokens v3.1/v3.3): faixa navy com "‹ Reservas", cartão subindo sobre ela com ícone em
 * quadrado colorido, título, texto e ações; o canhoto traz o código grande e o que foi pedido em
 * Geist Mono. O cartão é o TicketCard vertical que vira horizontal (canhoto embaixo) quando ele
 * mesmo tem menos de 744px. No celular as ações e o aviso de nova tentativa saem do cartão e vão
 * para o pé da tela, como no MobileError.
 *
 * Fica dentro do `<main>` de quem chama (shell autenticado ou página avulsa).
 */
export function ErrorTicket({
  kind,
  requested,
  title,
  body,
  actions,
  backHref = '/reservations',
}: {
  kind: ErrorKind;
  /** O que foi pedido (código, ação ou "GET /caminho"). Sem ele, o canhoto mostra só o código. */
  requested?: ReactNode;
  title?: string;
  body?: ReactNode;
  actions: ErrorAction[];
  backHref?: string;
}) {
  const copy = COPY[kind];
  const retryNote = kind === 'network' || kind === 'error';

  return (
    <div className="flex flex-1 flex-col">
      {/* Faixa navy (desktop 36/48/180, 14px; celular 10/12/150). */}
      <div className="shrink-0 bg-navy px-3 pt-2.5 pb-[150px] text-sm text-link-light md:px-12 md:pt-9 md:pb-[180px]">
        <Link
          href={backHref}
          className="inline-flex min-h-11 items-center gap-1 px-2 text-link-light no-underline hover:text-white md:gap-1.5 md:px-0 md:text-on-navy-muted"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
            className="size-[18px] md:size-4"
          >
            <path d="M15 6l-6 6 6 6" />
          </svg>
          Reservas
        </Link>
      </div>

      <div className="relative mx-4 -mt-[120px] md:mx-0 md:-mt-[140px] md:max-w-[1000px] md:px-12 md:pb-12">
        {/* Bases 480/264: as 400/200 do protótipo são content-box (+ respiros 40/32 dos lados);
            somadas, 744px: abaixo disso o protótipo quebra a linha e o canhoto desce. */}
        <TicketCard
          as="section"
          role="alert"
          aria-labelledby={titleId}
          orientation="vertical"
          responsive
          breakpoint={744}
          radius={20}
          shadow="raised"
          headClassName="@min-[744px]:flex-[3_1_480px]"
          stubClassName="@min-[744px]:flex-[1_1_264px]"
          head={
            <div className="flex flex-col gap-3 px-[22px] pt-6 pb-5 md:gap-4 md:px-10 md:py-9">
              <span
                data-error-icon
                className={cx(
                  'flex size-[52px] items-center justify-center rounded-[15px] md:size-14 md:rounded-2xl',
                  copy.iconColors,
                )}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  className="size-6 md:size-[26px]"
                >
                  <path d={copy.icon} />
                </svg>
              </span>
              <h1
                id={titleId}
                className="m-0 text-[27px] leading-[1.1] font-semibold tracking-[-0.02em] md:text-[36px] md:leading-[1.08] md:tracking-[-0.025em]"
              >
                {title ?? copy.title}
              </h1>
              <p className="m-0 text-[15px] leading-[1.55] text-ink-tertiary md:max-w-[52ch] md:text-[17px]">
                {body ?? copy.body}
              </p>
              {retryNote && (
                <RetryStatus className="m-0 hidden text-sm text-status-pending-fg md:block" />
              )}
              <div className="mt-2 hidden flex-wrap gap-2.5 md:flex">
                <ErrorActions actions={actions} layout="inline" />
              </div>
            </div>
          }
          stub={
            <div className="flex justify-between gap-3 px-[22px] pt-3.5 pb-5 md:@max-[744px]:px-10 @min-[744px]:flex-col @min-[744px]:justify-center @min-[744px]:gap-[18px] @min-[744px]:px-8 @min-[744px]:py-9">
              <div className="flex flex-col gap-0.5 @min-[744px]:gap-1">
                <span className="text-xs/[normal] text-ink-secondary @min-[744px]:text-[13px]/[normal]">
                  Código
                </span>
                <span className="text-[30px] leading-none font-bold tracking-[-0.04em] text-navy tabular-nums @min-[744px]:text-[44px]">
                  {copy.code}
                </span>
              </div>
              {requested !== undefined && (
                <div className="flex min-w-0 flex-col items-end gap-0.5 @min-[744px]:items-start @min-[744px]:gap-1">
                  <span className="text-xs/[normal] text-ink-secondary @min-[744px]:text-[13px]/[normal]">
                    {copy.metaLabel}
                  </span>
                  <span className="font-mono text-sm/[normal] [overflow-wrap:anywhere] text-right @min-[744px]:text-left @min-[744px]:text-[15px]/[normal]">
                    {requested}
                  </span>
                </div>
              )}
            </div>
          }
        />
      </div>

      {retryNote && (
        <RetryStatus className="mx-5 mt-4 mb-0 text-sm leading-[1.45] text-status-pending-fg md:hidden" />
      )}
      <div className="mt-auto flex flex-col gap-2.5 px-4 pt-4 pb-[22px] md:hidden">
        <ErrorActions actions={actions} layout="stacked" />
      </div>
    </div>
  );
}
