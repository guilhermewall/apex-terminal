import { Skeleton } from '@/components/ui/skeleton';
import { cx } from '@/components/ui/cx';
import type { SlotChoice } from '@/lib/reservations/new-reservation';

export type SlotPickerStatus = 'ok' | 'loading' | 'error' | 'no-resource';

/**
 * "Horário" (MobileNew.dc.html:43-50; no desktop, o mesmo bloco da Galeria, ResourceGallery:51-56,
 * dentro de um card como o "Passageiro principal"). Grade de 2 colunas, 8px; cada horário é um
 * botão 58px (62px no desktop) raio 12 com o intervalo 16px 600 tabular (17px no desktop) e a nota
 * 12px. Já confirmado: desabilitado, riscado, borda tracejada. Escolhido: navy com anel latão de 3px
 * e `aria-pressed`.
 */
export function SlotPicker({
  status,
  choices,
  subtitle,
  error,
  errorId,
  onPick,
  onRetry,
}: {
  status: SlotPickerStatus;
  choices: SlotChoice[];
  subtitle: string;
  error?: string;
  errorId: string;
  onPick: (id: string) => void;
  onRetry: () => void;
}) {
  return (
    <fieldset
      aria-describedby={error ? errorId : undefined}
      className="m-0 flex min-w-0 flex-col gap-2.5 border-0 p-0 md:gap-4 md:rounded-card md:border md:border-border md:bg-surface md:px-6 md:pt-[22px] md:pb-6"
    >
      <legend className="mb-2.5 p-0 text-[17px] font-semibold md:float-left md:mb-1 md:text-xl">
        Horário
      </legend>
      <p className="m-0 hidden text-sm leading-[1.45] text-ink-secondary md:block md:clear-both md:-mt-2.5">
        {subtitle}
      </p>
      {status === 'no-resource' && (
        <p className="m-0 text-sm text-ink-secondary">Escolha um recurso para ver os horários.</p>
      )}
      {status === 'loading' && (
        <div aria-busy="true" aria-label="Carregando horários" className="grid grid-cols-2 gap-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-[58px] rounded-button md:h-[62px]" />
          ))}
        </div>
      )}
      {status === 'error' && (
        <div className="flex flex-wrap items-center gap-3">
          <p className="m-0 text-sm text-error">Não foi possível carregar os horários.</p>
          <button
            type="button"
            onClick={onRetry}
            className="min-h-11 cursor-pointer rounded-input border border-border-input bg-surface px-4 text-sm font-medium text-navy hover:bg-canvas"
          >
            Tentar novamente
          </button>
        </div>
      )}
      {status === 'ok' &&
        (choices.length === 0 ? (
          <p className="m-0 text-sm text-ink-secondary">Sem horários neste dia.</p>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {choices.map((choice) => (
              <button
                key={choice.id}
                type="button"
                disabled={choice.taken}
                aria-pressed={choice.selected}
                onClick={() => onPick(choice.id)}
                className={cx(
                  'flex min-h-[58px] flex-col items-start gap-0.5 rounded-button border px-3 py-[9px] text-left md:min-h-[62px] md:py-2.5',
                  choice.taken
                    ? 'cursor-not-allowed border-dashed border-border-input bg-canvas text-ink-disabled line-through'
                    : choice.selected
                      ? 'cursor-pointer border-navy bg-navy text-white shadow-slot-selected'
                      : 'cursor-pointer border-border-input bg-surface text-ink hover:border-border-hover',
                )}
              >
                <span className="text-base font-semibold tabular-nums md:text-[17px]">
                  {choice.label}
                </span>
                <span className="text-xs">{choice.note}</span>
              </button>
            ))}
          </div>
        ))}
      {error && (
        <span id={errorId} className="text-[13px] text-error">
          {error}
        </span>
      )}
    </fieldset>
  );
}
