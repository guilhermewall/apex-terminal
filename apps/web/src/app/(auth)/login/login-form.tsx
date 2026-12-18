'use client';

import { loginBody } from '@apex/contracts';
import { type FormEvent, useActionState, useState } from 'react';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { type LoginState, loginAction } from './actions';

type FieldErrors = NonNullable<LoginState['fieldErrors']>;

function clientErrors(form: HTMLFormElement): FieldErrors | null {
  const data = new FormData(form);
  const parsed = loginBody.safeParse({ email: data.get('email'), password: data.get('password') });
  if (parsed.success) return null;
  const errors: FieldErrors = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0];
    if ((field === 'email' || field === 'password') && !errors[field])
      errors[field] = issue.message;
  }
  return errors;
}

/**
 * Formulário de login (Main.dc.html:48-73, MobileLogin.dc.html:37-51). Valida no client com o
 * mesmo `loginBody` da action; o botão fica pendente durante o envio. Só e-mail, senha e o `next`
 * (já saneado no servidor) sobem; nenhum token passa por aqui.
 */
export function LoginForm({
  next,
  label,
  desktopLabel,
}: {
  next: string;
  label: string;
  /** Rótulo a partir de md quando difere do mobile ("Entrar e voltar para Reservas"). */
  desktopLabel?: string;
}) {
  const [state, formAction, pending] = useActionState<LoginState, FormData>(loginAction, {});
  const [localErrors, setLocalErrors] = useState<FieldErrors | null>(null);
  const errors = localErrors ?? state.fieldErrors ?? {};

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const found = clientErrors(event.currentTarget);
    setLocalErrors(found);
    if (found) event.preventDefault();
  }

  return (
    <form
      action={formAction}
      onSubmit={onSubmit}
      noValidate
      className="relative -mt-[18px] flex flex-col gap-4 rounded-[22px] bg-surface px-[18px] py-[22px] shadow-login-card-sm md:gap-5 md:p-8 md:shadow-floating-strong"
    >
      <div className="flex flex-col gap-1 md:gap-1.5">
        <h2 className="text-[26px] font-semibold tracking-[-0.02em] md:text-[30px]">Entrar</h2>
        <p className="text-sm leading-[1.45] text-ink-secondary md:text-[15px] md:leading-normal">
          Use a conta que a administração do terminal criou para você.
        </p>
      </div>

      <input type="hidden" name="next" value={next} />

      <Field label="E-mail" error={errors.email} className="md:gap-2">
        <Input
          id="email"
          name="email"
          type="email"
          size="lg"
          autoComplete="username"
          inputMode="email"
          defaultValue={state.values?.email ?? ''}
        />
      </Field>
      <Field label="Senha" error={errors.password} className="md:gap-2">
        <Input id="pw" name="password" type="password" size="lg" autoComplete="current-password" />
      </Field>

      {state.formError && !localErrors && <Banner tone="error" title={state.formError} />}

      <Button
        type="submit"
        size="touch"
        pending={pending}
        pendingLabel="Entrando…"
        className="w-full md:h-[52px]"
      >
        {desktopLabel ? (
          <>
            <span className="md:hidden">{label}</span>
            <span className="hidden md:inline">{desktopLabel}</span>
          </>
        ) : (
          label
        )}
      </Button>

      <details className="border-t border-border pt-3 text-sm/[normal] text-ink-tertiary md:pt-3.5">
        {/* Altura visual do protótipo (36/32px); o ::before estende a área de toque para 44px
            sem mexer no layout. */}
        <summary className="relative flex min-h-9 cursor-pointer items-center font-medium text-ink before:absolute before:inset-x-0 before:-top-1 before:-bottom-1 md:min-h-8 md:before:-top-1.5 md:before:-bottom-1.5">
          Contas de demonstração
        </summary>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3.5 gap-y-2 md:mt-2.5 md:gap-x-4">
          <dt className="text-ink-secondary">Admin</dt>
          <dd className="font-mono text-[13px]">admin@apex.dev</dd>
          <dt className="text-ink-secondary">Agente</dt>
          <dd className="font-mono text-[13px]">agent@apex.dev</dd>
          <dt className="text-ink-secondary">Leitura</dt>
          <dd className="font-mono text-[13px]">viewer@apex.dev</dd>
        </dl>
        <p className="mt-2 text-[13px] text-ink-secondary md:mt-2.5">Senha de todas no README.</p>
      </details>
    </form>
  );
}
