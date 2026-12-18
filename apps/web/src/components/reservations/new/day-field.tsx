'use client';

import { localDate, type LocalDate } from '@apex/contracts';
import { useRef, useState } from 'react';

/**
 * Campo "Dia" do desktop (NewReservation.dc.html:56): rótulo 14px #3B4559 e `input type=date` de
 * 170×44, raio 10, 14px. Como o da listagem: pelo teclado o navegador entrega uma data válida a cada
 * segmento digitado, então teclado só confirma no Enter (que também não pode enviar o formulário)
 * ou ao sair do campo; uma escolha no calendário nativo confirma na hora.
 */
export function DayField({
  date,
  min,
  onCommit,
}: {
  date: LocalDate;
  min: LocalDate;
  onCommit: (date: LocalDate) => void;
}) {
  const [draft, setDraft] = useState<string>(date);
  const [shown, setShown] = useState(date);
  if (shown !== date) {
    setShown(date);
    setDraft(date);
  }
  const typing = useRef(false);
  const commit = (value: string) => {
    typing.current = false;
    if (value !== date && localDate.safeParse(value).success && value >= min) onCommit(value);
    else setDraft(date);
  };
  return (
    <div className="flex items-center gap-2">
      <label htmlFor="new-day" className="text-sm text-ink-tertiary">
        Dia
      </label>
      <input
        id="new-day"
        type="date"
        min={min}
        value={draft}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            commit(event.currentTarget.value);
          } else if (event.key !== 'Tab' && event.key !== 'Escape') typing.current = true;
        }}
        onPointerDown={() => {
          typing.current = false;
        }}
        onChange={(event) => {
          setDraft(event.target.value);
          if (!typing.current) commit(event.target.value);
        }}
        onBlur={(event) => {
          if (typing.current) commit(event.currentTarget.value);
        }}
        className="h-11 w-[170px] rounded-input border border-border-input bg-surface px-3 text-sm text-ink"
      />
    </div>
  );
}

/**
 * Chip de data do celular (MobileNew.dc.html:39): #EAF0FA, navy, 13px, ícone de calendário. No
 * protótipo é só informação; aqui um `input type=date` transparente por cima abre o calendário
 * nativo, e a área de toque vai a 44px sem mudar o desenho.
 */
export function DayChip({
  date,
  min,
  label,
  onCommit,
}: {
  date: LocalDate;
  min: LocalDate;
  label: string;
  onCommit: (date: LocalDate) => void;
}) {
  return (
    <span className="relative inline-flex items-center gap-1.5 rounded-chip bg-tint px-2.5 py-1.5 text-navy">
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        aria-hidden="true"
      >
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M3 10h18M8 3v4M16 3v4" />
      </svg>
      <span aria-hidden="true">{label}</span>
      <input
        type="date"
        aria-label={`Dia da reserva, ${label}`}
        min={min}
        value={date}
        onChange={(event) => {
          const value = event.target.value;
          if (value !== date && localDate.safeParse(value).success && value >= min) onCommit(value);
        }}
        className="absolute inset-x-0 -inset-y-2 h-auto w-full cursor-pointer opacity-0"
      />
    </span>
  );
}
