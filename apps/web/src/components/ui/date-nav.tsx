'use client';

import { localDate, type LocalDate } from '@apex/contracts';
import Link from 'next/link';
import { useRef, useState } from 'react';

function Chevron({ direction }: { direction: 'left' | 'right' }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d={direction === 'left' ? 'M15 6l-6 6 6 6' : 'M9 6l6 6-6 6'} />
    </svg>
  );
}

const ARROW =
  'relative flex size-10 items-center justify-center rounded-input text-white hover:bg-white/10 hover:text-white before:absolute before:-inset-0.5';

/**
 * Seletor de dia das faixas navy (Reservations.dc.html:53-58, AdminSlots.dc.html:66-71): ‹ campo
 * de data ›, numa caixa translúcida (raio 14, borda branca 14%, fundo 8%, 4px). As setas são links
 * (o servidor já sabe o dia anterior e o próximo; 40px, alvo estendido a 44). Quem usa decide para
 * onde a data escolhida no campo leva (`onNavigate`).
 */
export function DateNav({
  id,
  label,
  date,
  prevHref,
  nextHref,
  onNavigate,
}: {
  id: string;
  label: string;
  date: LocalDate;
  prevHref: string;
  nextHref: string;
  onNavigate: (date: LocalDate | null) => void;
}) {
  return (
    <div className="flex items-center gap-1 rounded-[14px] border border-white/14 bg-white/8 p-1">
      <Link href={prevHref} aria-label="Dia anterior" scroll={false} className={ARROW}>
        <Chevron direction="left" />
      </Link>
      <DateNavInput id={id} label={label} date={date} onNavigate={onNavigate} />
      <Link href={nextHref} aria-label="Próximo dia" scroll={false} className={ARROW}>
        <Chevron direction="right" />
      </Link>
    </div>
  );
}

/**
 * O campo: rótulo só para leitor de tela e `input type=date` transparente sobre o navy. Pelo teclado o navegador entrega uma data válida a cada segmento digitado (digitar "28"
 * passa por 02/12), então teclado só navega no Enter ou ao sair do campo; uma escolha no
 * calendário nativo (change sem tecla antes) navega na hora. "Limpar" do calendário pede `null`
 * (quem usa volta para hoje); apagar pelo teclado só desfaz a edição.
 */
function DateNavInput({
  id,
  label,
  date,
  onNavigate,
}: {
  id: string;
  label: string;
  date: LocalDate;
  onNavigate: (date: LocalDate | null) => void;
}) {
  const [draft, setDraft] = useState<string>(date);
  const [shown, setShown] = useState(date);
  if (shown !== date) {
    setShown(date);
    setDraft(date);
  }
  const typing = useRef(false);
  const commit = (value: string, fromPicker = false) => {
    typing.current = false;
    if (value === date) return;
    if (value === '') {
      if (fromPicker) onNavigate(null);
      else setDraft(date);
    } else if (localDate.safeParse(value).success) onNavigate(value);
  };
  return (
    <>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <input
        id={id}
        type="date"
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
          const value = event.target.value;
          setDraft(value);
          if (!typing.current) commit(value, true);
        }}
        onBlur={(event) => {
          if (typing.current) commit(event.currentTarget.value);
        }}
        className="h-10 rounded-input border-0 bg-transparent px-2.5 text-[15px] text-white [color-scheme:dark]"
      />
    </>
  );
}
