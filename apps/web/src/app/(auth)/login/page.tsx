import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { Logo } from '@/components/brand/logo';
import { safeNext } from '@/lib/auth/safe-next';
import { resolveLobbyPhoto } from '@/lib/resources/photo';
import { LoginForm } from './login-form';
import { getLoginStub, type LoginStub } from './login-stub';

export const metadata: Metadata = { title: 'Entrar' };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

function ClockIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
      className="mt-px size-[18px] shrink-0 md:size-5"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

/** Canhoto por trás do card (Main.dc.html:36-47, MobileLogin.dc.html:31-36). */
function Stub({ stub }: { stub: LoginStub }) {
  const box =
    'relative mx-[14px] flex gap-2.5 rounded-t-[18px] px-4 pt-3 pb-[30px] md:mx-[22px] md:gap-3 md:px-5 md:pt-4 md:pb-[34px]';

  if (stub.kind === 'expired') {
    return (
      <section
        role="status"
        className={`${box} items-start bg-status-pending-bg text-status-pending-fg`}
      >
        <ClockIcon />
        <div className="text-sm leading-[1.45] md:flex md:flex-col md:gap-0.5">
          <strong className="font-semibold md:text-[15px]">
            Sua sessão expirou. Entre novamente para continuar.
          </strong>{' '}
          <span className="md:hidden">Depois você volta para {stub.destination.short}.</span>
          <span className="hidden md:inline">
            Depois de entrar, você volta para {stub.destination.long}.
          </span>
        </div>
      </section>
    );
  }

  if (stub.kind === 'slot') {
    const what = stub.people ? `${stub.resourceName}, ${stub.people}` : stub.resourceName;
    return (
      <section
        aria-label="Horário escolhido"
        className={`${box} items-center justify-between bg-tint text-ink`}
      >
        <div className="flex min-w-0 flex-col text-sm leading-[1.4] md:gap-0.5 md:leading-[normal]">
          <span className="text-ink-tertiary md:hidden">Depois de entrar:</span>
          <span className="hidden text-[13px] text-ink-tertiary md:inline">
            Depois de entrar, você continua com
          </span>
          <span className="font-semibold md:text-base/[normal]">{what}</span>
        </div>
        <div className="flex shrink-0 flex-col items-end">
          <span className="hidden text-xs/[normal] text-ink-tertiary md:inline">{stub.day}</span>
          <span className="text-[22px] font-bold tracking-[-0.03em] text-navy tabular-nums md:text-[26px] md:leading-[1.1]">
            {stub.time}
          </span>
        </div>
      </section>
    );
  }

  return null;
}

/**
 * Foto do saguão (`resolveLobbyPhoto`, mesmo mecanismo das fotos dos recursos: arquivo em public/
 * e manifesto, com blur na carga). Decorativa, por isso `alt=""`. Sem o arquivo, o placeholder.
 */
function LobbyPhoto() {
  const photo = resolveLobbyPhoto();
  if (photo.src) {
    return (
      <Image
        src={photo.src}
        alt=""
        fill
        priority
        sizes="100vw"
        className="object-cover"
        {...(photo.blurDataURL && { placeholder: 'blur', blurDataURL: photo.blurDataURL })}
      />
    );
  }
  return (
    <div
      data-picture-slot
      className="absolute inset-0 flex items-center justify-center bg-photo-placeholder-dark text-[13px] text-photo-placeholder-dark-text md:items-end md:justify-start md:pb-7 md:pl-12 md:text-sm"
    >
      {photo.caption}
    </div>
  );
}

/**
 * Login (Main.dc.html no desktop, MobileLogin.dc.html abaixo de md). Variantes do canhoto pelos
 * searchParams: `reason=expired` (âmbar), `next=/reservations/new?slotId=…` (horário escolhido) ou
 * direto (sem canhoto). O `next` passa por safeNext aqui e de novo na action.
 */
export default async function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const rawNext = first(params.next);
  const next = safeNext(rawNext);
  const stub = await getLoginStub({ next, expired: first(params.reason) === 'expired' });

  const label = stub.kind === 'slot' ? 'Entrar e continuar a reserva' : 'Entrar';
  const desktopLabel =
    stub.kind === 'expired' ? `Entrar e voltar para ${stub.destination.short}` : undefined;

  return (
    <main className="relative flex min-h-dvh flex-col bg-canvas leading-[normal] text-ink md:overflow-hidden md:bg-navy">
      {/* Foto: faixa de 300px no celular, cheia no desktop. Decorativa. */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-[300px] overflow-hidden bg-navy md:inset-0 md:h-auto"
      >
        <LobbyPhoto />
        <div className="absolute inset-0 login-veil-mobile md:login-veil" />
      </div>

      <div className="relative mx-auto flex w-full max-w-[1240px] flex-1 flex-col pb-6 md:gap-10 md:px-12 md:pt-8 md:pb-14">
        <header className="flex items-center justify-between px-4 py-3 text-white md:gap-4 md:p-0">
          <Link
            href="/"
            aria-label="Apex Terminal, início"
            className="flex min-h-11 items-center text-white no-underline md:min-h-0"
          >
            <span className="flex md:hidden">
              <Logo variant="light" size="sm" />
            </span>
            <span className="hidden md:flex">
              <Logo variant="light" size="lg" />
            </span>
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-1.5 text-sm/[normal] text-on-navy-muted no-underline hover:text-white md:text-[15px]"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
              className="hidden md:block"
            >
              <path d="M15 6l-6 6 6 6" />
            </svg>
            <span className="md:hidden">Ver horários</span>
            <span className="hidden md:inline">Ver horários livres</span>
          </Link>
        </header>

        <div className="flex flex-col md:flex-1 md:flex-row md:flex-wrap md:items-center md:justify-between md:gap-12">
          <div className="relative h-[232px] md:flex md:h-auto md:max-w-[520px] md:min-w-0 md:flex-[1_1_420px] md:flex-col md:gap-4">
            <h1 className="absolute right-4 bottom-[92px] left-4 text-[30px] leading-[1.08] font-semibold tracking-[-0.025em] text-white md:static md:text-5xl md:leading-[1.05] md:tracking-[-0.03em]">
              Reservas do terminal executivo
            </h1>
            <p className="hidden text-[17px] leading-[1.55] text-on-navy-muted md:block">
              Salas VIP, gates, hangares e serviços de solo. Cada reserva é conferida e confirmada
              pela equipe antes do embarque.
            </p>
          </div>

          <div className="relative mx-3 -mt-[72px] flex min-w-0 flex-col md:mx-0 md:mt-0 md:flex-[0_1_440px]">
            <Stub stub={stub} />
            <LoginForm
              next={rawNext ? next : ''}
              label={label}
              {...(desktopLabel && { desktopLabel })}
            />
          </div>
        </div>
      </div>
    </main>
  );
}
