'use client';

import { type LocalDate, localDate } from '@apex/contracts';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { createSlotAction } from '@/app/(app)/admin/slots/actions';
import { cx } from '@/components/ui/cx';
import { validateProposal } from '@/lib/admin/board';
import { boardHref } from '@/lib/admin/board-query';
import { FREE_TIME_MESSAGE, proposalMessage } from '@/lib/admin/mutations';
import {
  type NewPanelModel,
  PANEL_HEADING_ID,
  type PanelVariant,
  selectionKey,
} from '@/lib/admin/panel';
import { keepPanelFocus } from './panel/panel-focus';
import { CONTROL, NewSlotField } from './panel/styles';
import { bannerText, useAdminFeedback, usePanelAction } from './panel-feedback';

/** Caixa de erro do formulário (AdminSlots.dc.html:138; Mobile :92): 12/14, raio 12, 14px. */
const ERROR_BOX =
  'm-0 rounded-button border border-error-banner-border bg-error-banner-bg px-3.5 py-3 text-sm leading-[1.45] text-error-banner-fg';

/**
 * Formulário de novo slot (AdminSlots.dc.html:127-143; MobileAdminSlots.dc.html:80-97): Recurso,
 * Data, Início e Fim, a validação ao digitar e "Criar slot".
 *
 * - Valida com `validateProposal` (a mesma régua do mapa) e mostra as frases do protótipo: "O fim
 *   precisa ser depois do início." e "{A|O} {recurso} já tem um slot das {a} às {b} que sobrepõe
 *   este horário."; com erro, os horários ficam inválidos e o botão desabilitado; sem erro, a linha
 *   verde "Horário livre neste recurso: {a} às {b}.".
 * - A URL acompanha o formulário, para o mapa desenhar a proposta (verde ou vermelha) no mesmo
 *   horário. Início e fim reescrevem a URL com o `history.replaceState` nativo, que o App Router
 *   acompanha sem buscar a página: a região com chave não remonta e o campo não perde o foco a
 *   cada tecla (`LiveProposal` relê a URL). Recurso e data fazem `router.replace`: a lista e o
 *   mapa são de outro recurso ou dia, e o foco volta ao campo depois (`keepPanelFocus`).
 * - A recusa da API (409 SLOT_OVERLAP, 422 no passado, rede) aparece na mesma caixa. Com o mapa
 *   relido, o conflito novo já cai na validação local, e a frase é a do protótipo.
 */
export function NewSlotForm({ model, variant }: { model: NewPanelModel; variant: PanelVariant }) {
  const router = useRouter();
  const id = (name: string) => `${variant}-ns-${name}`;
  const sheet = variant === 'sheet';

  const [date, setDate] = useState<string>(model.date);
  const [resourceId, setResourceId] = useState(model.resourceId ?? '');
  const [start, setStart] = useState(model.start);
  const [end, setEnd] = useState(model.end);

  const now = useMemo(() => (model.now ? new Date(model.now) : undefined), [model.now]);
  const local = proposalMessage(validateProposal(model.board, resourceId, start, end, now));
  const key = selectionKey({ kind: 'new', resourceId: resourceId || null, start, end });
  const { feedback } = useAdminFeedback();
  const { formAction, disabled } = usePanelAction(key, createSlotAction);
  const server =
    feedback?.key === key && feedback.result.banner ? bannerText(feedback.result.banner) : null;
  const error = local ?? server;
  const errorId = id('err');

  const href = (next: { date?: string; resourceId?: string; start?: string; end?: string }) =>
    boardHref((next.date ?? date) as LocalDate, {
      kind: 'new',
      resourceId: (next.resourceId ?? resourceId) || null,
      start: next.start ?? start,
      end: next.end ?? end,
    });
  /** Só a URL (sem buscar a página): o mapa redesenha a proposta, o formulário fica montado. */
  const rewrite = (next: { start?: string; end?: string }) =>
    window.history.replaceState(null, '', href(next));
  /** Outro recurso ou dia: a página é relida (lista, mapa e painel do recurso novo). */
  const navigate = (next: { date?: string; resourceId?: string }) => {
    // O foco volta a este controle quando a página relida chegar (e não ao título do painel).
    keepPanelFocus(
      selectionKey({
        kind: 'new',
        resourceId: (next.resourceId ?? resourceId) || null,
        start,
        end,
      }),
    );
    router.replace(href(next), { scroll: false });
  };

  const timeClass = cx(CONTROL[variant], local && 'border-error-border');
  return (
    // O <form> tem o nome do título do painel, como no protótipo (AdminSlots.dc.html:128).
    <form action={formAction} aria-labelledby={PANEL_HEADING_ID[variant]} className="contents">
      <NewSlotField id={id('r')} label="Recurso">
        <select
          id={id('r')}
          name="resourceId"
          value={resourceId}
          onChange={(event) => {
            setResourceId(event.target.value);
            navigate({ resourceId: event.target.value });
          }}
          className={CONTROL[variant]}
        >
          {model.resources.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </NewSlotField>
      <NewSlotField id={id('d')} label="Data">
        <input
          id={id('d')}
          name="date"
          type="date"
          value={date}
          onChange={(event) => {
            const value = event.target.value;
            setDate(value);
            if (localDate.safeParse(value).success) navigate({ date: value });
          }}
          className={CONTROL[variant]}
        />
      </NewSlotField>
      <div className={cx('grid grid-cols-2', sheet ? 'gap-2.5' : 'gap-3')}>
        <NewSlotField id={id('s')} label="Início">
          <input
            id={id('s')}
            name="start"
            type="time"
            step={900}
            value={start}
            aria-invalid={local ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            onChange={(event) => {
              setStart(event.target.value);
              rewrite({ start: event.target.value });
            }}
            className={timeClass}
          />
        </NewSlotField>
        <NewSlotField id={id('e')} label="Fim">
          <input
            id={id('e')}
            name="end"
            type="time"
            step={900}
            value={end}
            aria-invalid={local ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            onChange={(event) => {
              setEnd(event.target.value);
              rewrite({ end: event.target.value });
            }}
            className={timeClass}
          />
        </NewSlotField>
      </div>
      {error &&
        (sheet ? (
          <p id={errorId} role="alert" tabIndex={-1} className={cx(ERROR_BOX, 'outline-none')}>
            {error}
          </p>
        ) : (
          <div
            id={errorId}
            role="alert"
            tabIndex={-1}
            className={cx(ERROR_BOX, 'flex items-start gap-2.5 outline-none')}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              aria-hidden="true"
              className="mt-px shrink-0"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v6M12 16.5h.01" />
            </svg>
            <span>{error}</span>
          </div>
        ))}
      {!error && (
        <p className="m-0 text-sm text-status-checked-in-fg">{FREE_TIME_MESSAGE(start, end)}</p>
      )}
      <button
        type="submit"
        disabled={!!local || disabled}
        className={cx(
          'border-0 font-semibold',
          sheet ? 'h-[54px] rounded-button-mobile' : 'h-[50px] rounded-button',
          'cursor-pointer bg-navy text-white enabled:hover:bg-navy-hover disabled:cursor-not-allowed disabled:bg-border disabled:text-ink-secondary',
        )}
      >
        Criar slot
      </button>
    </form>
  );
}
