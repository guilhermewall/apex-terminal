import type { ReactNode } from 'react';
import { PhotoCredit } from '@/components/reservations/photo-credit';
import { ResourcePhoto, type ResourcePhotoData } from '@/components/reservations/resource-photo';
import type { NextFreeCardData } from '@/lib/public/next-free';
import { NextFreeCard } from './next-free-card';

/**
 * Faixa de abertura da Home sobre a foto do pátio com o véu navy:
 * - desktop (Home.dc.html:52-87): no mínimo 640px; `.wrap` de 1144px de conteúdo (content-box no
 *   protótipo, por isso 1240 com os respiros de 48); texto e cartão alinhados embaixo, com 136px
 *   para o card de busca subir −84px sobre a foto (Tarefa 4);
 * - celular (MobileHome.dc.html:38-49): 540px fixos, texto a 140px do fim, sem o cartão.
 *
 * O crédito da foto fica embaixo, à direita, só no desktop.
 *
 * O cabeçalho entra por `header`: no protótipo ele mora dentro da faixa, sobre a foto.
 */
export function Hero({
  header,
  photo,
  nextFree,
}: {
  header: ReactNode;
  photo: ResourcePhotoData;
  nextFree: NextFreeCardData | null;
}) {
  return (
    <section className="relative h-[540px] overflow-hidden bg-navy md:h-auto md:min-h-[640px]">
      <ResourcePhoto variant="backdrop" photo={photo} priority />
      <div aria-hidden="true" className="hero-veil-mobile md:hero-veil absolute inset-0" />
      <div className="relative flex h-full flex-col md:mx-auto md:min-h-[640px] md:max-w-[1240px] md:px-12">
        {header}
        <div className="flex flex-1 flex-wrap items-end justify-between gap-8 px-4 pb-[140px] md:px-0 md:pb-[136px]">
          <div className="flex min-w-0 flex-[1_1_100%] flex-col gap-2.5 text-white md:max-w-[620px] md:flex-[1_1_480px] md:gap-4">
            <h1 className="m-0 text-[34px] leading-[1.05] font-semibold tracking-[-0.03em] md:text-[52px]">
              Salas, gates e hangares no horário do seu voo
            </h1>
            <p className="m-0 text-[15px] leading-[1.5] text-on-navy-muted md:max-w-[52ch] md:text-[17px] md:leading-[1.55]">
              Veja o que está livre no Terminal E sem criar conta.
              <span className="hidden md:inline">
                {' '}
                As reservas são feitas pela equipe do terminal. Fale com a recepção ou com o seu
                operador para reservar.
              </span>
            </p>
          </div>
          {nextFree && <NextFreeCard card={nextFree} />}
        </div>
        {/* Crédito na faixa livre entre o cartão "próximo horário" e o card de busca, que sobe
            84px sobre a foto. No celular não há espaço livre: o crédito fica no CREDITS.md. */}
        <PhotoCredit
          photo={photo}
          className="absolute right-12 bottom-[96px] hidden text-on-navy-muted md:block"
        />
      </div>
    </section>
  );
}
