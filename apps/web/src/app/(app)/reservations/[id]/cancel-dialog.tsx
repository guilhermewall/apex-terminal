'use client';

import { useState } from 'react';
import { useFormStatus } from 'react-dom';
import { Button } from '@/components/ui/button';
import { Dialog, DialogActions, DialogClose } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Textarea } from '@/components/ui/input';
import {
  type ActionResult,
  CANCEL_REASON_MAX,
  type cancelDialogCopy,
} from '@/lib/reservations/detail';
import { cancelAction } from './actions';

/** Texto do celular abaixo de sm (folha), do desktop a partir de sm (modal), o mesmo corte do Dialog. */
function ByBreakpoint({ mobile, desktop }: { mobile: string; desktop: string }) {
  return (
    <>
      <span className="sm:hidden">{mobile}</span>
      <span className="hidden sm:inline">{desktop}</span>
    </>
  );
}

function ConfirmCancelButton() {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      variant="danger"
      size="sheet-lg"
      pending={pending}
      pendingLabel="Cancelando…"
    >
      Cancelar reserva
    </Button>
  );
}

/**
 * Diálogo de cancelamento: modal no desktop (Detail.dc.html:100-111) e folha que sobe de baixo no
 * celular (MobileDetail.dc.html:86-97), com título e texto de cada desenho. Motivo opcional, até
 * 300 caracteres (o `maxLength` não deixa passar; a action valida de novo com o schema da API), com
 * contador quando há texto. Erro de campo fica aqui; erro da API fecha o diálogo e vira o banner
 * do topo, porque a reserva foi relida e o que está atrás pode ter mudado.
 */
export function CancelDialog({
  open,
  onOpenChange,
  id,
  copy,
  run,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  id: string;
  copy: ReturnType<typeof cancelDialogCopy>;
  run: (action: () => Promise<ActionResult>) => Promise<ActionResult | undefined>;
}) {
  const [length, setLength] = useState(0);
  const [fieldError, setFieldError] = useState<string>();

  const change = (next: boolean) => {
    if (!next) {
      setLength(0);
      setFieldError(undefined);
    }
    onOpenChange(next);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={change}
      title={<ByBreakpoint mobile={copy.titleMobile} desktop={copy.title} />}
      description={<ByBreakpoint mobile={copy.bodyMobile} desktop={copy.body} />}
    >
      <form
        action={async (formData) => {
          setFieldError(undefined);
          const result = await run(() => cancelAction(id, { ok: false }, formData));
          if (result?.fieldError) {
            setFieldError(result.fieldError);
            return;
          }
          change(false);
        }}
        className="flex flex-col gap-3.5 sm:gap-4"
      >
        <Field
          label={
            <>
              Motivo{' '}
              <span className="font-normal text-ink-secondary">
                <ByBreakpoint mobile="(opcional)" desktop="(opcional, aparece no histórico)" />
              </span>
            </>
          }
          {...(fieldError && { error: fieldError })}
          {...(length > 0 && { hint: `${length}/${CANCEL_REASON_MAX}` })}
        >
          <Textarea
            name="reason"
            variant="dialog"
            maxLength={CANCEL_REASON_MAX}
            onChange={(event) => setLength(event.currentTarget.value.length)}
            className="sm:min-h-[calc(3lh+22px)]"
          />
        </Field>
        <DialogActions>
          <ConfirmCancelButton />
          <DialogClose asChild>
            <Button variant="secondary" size="sheet-md">
              Manter reserva
            </Button>
          </DialogClose>
        </DialogActions>
      </form>
    </Dialog>
  );
}
