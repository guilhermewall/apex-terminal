import Link from 'next/link';
import { TicketCard } from '@/components/reservations/ticket-card';
import type { NextFreeCardData } from '@/lib/public/next-free';

/** Horário grande do cartão: 34px 700, -0.04em, algarismos tabulares, navy. */
const TIME = 'text-[34px] leading-none font-bold tracking-[-0.04em] text-navy tabular-nums';

/**
 * "Próximo horário livre" flutuando na foto da Home (Home.dc.html:72-84): cartão de embarque
 * horizontal (raio 18, vão de 10px, picote recuado 14px) girado −2°, com a sombra da foto. Só no
 * desktop: o MobileHome não tem o cartão (design-tokens v3.3). O nome herda a cor do link, que
 * escurece sob o ponteiro como no protótipo (`a:hover`, Home.dc.html:14).
 */
export function NextFreeCard({ card }: { card: NextFreeCardData }) {
  return (
    <Link
      href={card.href}
      aria-label={card.ariaLabel}
      className="relative hidden min-w-0 flex-[0_1_300px] -rotate-2 flex-col text-ink no-underline hover:text-navy-hover md:flex"
    >
      <TicketCard
        as="div"
        orientation="horizontal"
        radius={18}
        shadow="photo"
        head={
          <div className="flex flex-col gap-1.5 px-5 pt-[18px] pb-3.5">
            <span className="text-[13px] text-ink-secondary">Próximo horário livre</span>
            <span className="text-[17px] font-semibold">{card.resourceName}</span>
            <span className="flex items-center gap-2.5">
              <span className={TIME}>{card.start}</span>
              <svg width="34" height="12" viewBox="0 0 34 12" fill="none" aria-hidden="true">
                <path
                  d="M2 6h28M25 2l5 4-5 4"
                  stroke="var(--color-brass)"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span className={TIME}>{card.end}</span>
            </span>
          </div>
        }
        stub={
          <div className="flex justify-between px-5 pt-3 pb-4 text-[14px] text-ink-tertiary">
            <span>{card.day}</span>
            {card.capacity && <span>{card.capacity}</span>}
          </div>
        }
      />
    </Link>
  );
}
