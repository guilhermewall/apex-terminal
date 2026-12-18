import type { LocalDate } from '@apex/contracts';
import type { SessionUser } from '@/lib/auth/session';
import type { ResourceGroup as GroupData } from '@/lib/public/availability';
import type { DayPeriod } from '@/lib/public/search';
import { GROUP_DESCRIPTION, GROUP_TITLE, mobileGroupNote } from '@/lib/public/results';
import { MobileServiceRow, PublicResourceCard } from './public-resource-card';

type GroupProps = {
  group: GroupData;
  date: LocalDate;
  today: LocalDate;
  period: DayPeriod;
  people: number;
  user: SessionUser | null;
};

/** Ids do protótipo (`g-vip`, `mg-vip`, …) para o aria-labelledby de cada seção. */
const SLUG: Record<GroupData['key'], string> = {
  VIP: 'vip',
  GATE: 'gate',
  HANGAR: 'hgr',
  SERV: 'svc',
};

/**
 * Grupo do desktop (Home.dc.html:20-23 e 133-207, `.grp`): fio no topo e 40px de respiro, coluna
 * de título (flex 1 1 220px; título 24px, descrição 15px até 32ch) e a grade auto-fill
 * minmax(220px, 1fr) com 20px entre os cards.
 */
export function DesktopResourceGroup({ group, ...props }: GroupProps) {
  const id = `g-${SLUG[group.key]}`;
  return (
    <section aria-labelledby={id} className="flex flex-wrap gap-8 border-t border-border py-10">
      <div className="flex min-w-0 flex-[1_1_220px] flex-col gap-2.5">
        <h3 id={id} className="m-0 text-[24px] font-semibold tracking-[-0.02em]">
          {GROUP_TITLE[group.key]}
        </h3>
        <p className="m-0 max-w-[32ch] text-[15px] leading-[1.55] text-ink-secondary">
          {GROUP_DESCRIPTION[group.key]}
        </p>
      </div>
      <div className="grid min-w-0 flex-[999_1_600px] grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-5">
        {group.resources.map((card) => (
          <PublicResourceCard key={card.resource.id} layout="desktop" card={card} {...props} />
        ))}
      </div>
    </section>
  );
}

/**
 * Grupo do celular (MobileHome.dc.html:15-16, 26-28 e 67-113): título 20px com a nota 13px na
 * mesma linha de base; cards de 244px num carrossel horizontal com scroll-snap e sem barra.
 * Serviços viram linhas empilhadas (`.sv`).
 */
export function MobileResourceGroup({ group, user, ...props }: GroupProps) {
  const id = `mg-${SLUG[group.key]}`;
  const heading = (
    <>
      <h3 id={id} className="m-0 text-[20px] font-semibold tracking-[-0.015em]">
        {GROUP_TITLE[group.key]}
      </h3>
      <span className="text-[13px] text-ink-secondary">{mobileGroupNote(group)}</span>
    </>
  );

  if (group.key === 'SERV') {
    return (
      <section aria-labelledby={id} className="flex flex-col gap-2.5 px-4">
        <div className="flex items-baseline justify-between pb-0.5">{heading}</div>
        {group.resources.map((card) => (
          <MobileServiceRow key={card.resource.id} card={card} {...props} />
        ))}
      </section>
    );
  }

  return (
    <section aria-labelledby={id}>
      <div className="flex items-baseline justify-between px-4 pb-3">{heading}</div>
      <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {group.resources.map((card) => (
          <PublicResourceCard
            key={card.resource.id}
            layout="mobile"
            card={card}
            user={user}
            {...props}
          />
        ))}
      </div>
    </section>
  );
}
