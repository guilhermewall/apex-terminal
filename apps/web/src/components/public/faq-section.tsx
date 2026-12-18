import { Faq } from './faq';
import { FAQ_DESKTOP, FAQ_MOBILE } from './faq-content';

/**
 * "Dúvidas sobre reservas": Home.dc.html:219-238 a partir de md, MobileHome.dc.html:117-127
 * abaixo. As duas listas existem no HTML (textos longos e curtos), cada uma visível no seu
 * breakpoint (CSS decide qual aparece, sem detectar o dispositivo no servidor).
 *
 * Desktop: `.wrap` de 1144px de conteúdo (content-box no protótipo: 1144 + 2×48 de respiro) com o
 * título à esquerda (1 1 280px) e a lista à direita (999 1 560px).
 */
export function FaqSection() {
  return (
    <section
      id="duvidas"
      aria-labelledby="duvidas-titulo"
      className="bg-surface md:border-t md:border-border"
    >
      <div className="flex flex-col gap-4 px-4 pt-9 pb-8 md:mx-auto md:max-w-[1240px] md:flex-row md:flex-wrap md:gap-12 md:px-12 md:pt-20 md:pb-[88px]">
        <div className="flex min-w-0 flex-col md:flex-[1_1_280px] md:gap-3">
          <h2
            id="duvidas-titulo"
            className="m-0 text-[26px] leading-[1.1] font-semibold tracking-[-0.02em] md:text-[38px] md:leading-[1.08] md:tracking-[-0.025em]"
          >
            Dúvidas sobre reservas
          </h2>
          <p className="m-0 hidden max-w-[34ch] text-[16px] leading-[1.55] text-ink-secondary md:block">
            As regras valem para todos os recursos do terminal. Ainda com dúvida? Fale com a equipe
            no balcão do Terminal E.
          </p>
        </div>
        <Faq
          items={FAQ_DESKTOP}
          variant="desktop"
          className="hidden min-w-0 md:flex md:flex-[999_1_560px]"
        />
        <Faq items={FAQ_MOBILE} variant="mobile" className="flex md:hidden" />
      </div>
    </section>
  );
}
