import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';
import { cx } from '@/components/ui/cx';

export type TicketShadow = 'float' | 'photo' | 'outline' | 'raised';

/**
 * Sombra no wrapper com `filter: drop-shadow`, que acompanha o recorte (design-tokens v3.3).
 * - float: cartão do Detalhe (desktop 0 12 24; mobile 0 10 18, MobileDetail).
 * - photo: sobre a foto da Home (0 18 30, navy profundo .35).
 * - outline: resumo da Nova reserva, contorno de 1px que contorna o vão no lugar da borda.
 * - raised: cartão de erro (desktop 0 16 28; mobile 0 14 24, .16).
 */
const SHADOWS: Record<TicketShadow, string> = {
  float: 'drop-shadow-ticket-sm md:drop-shadow-ticket',
  photo: 'drop-shadow-ticket-photo',
  outline: 'drop-shadow-ticket-outline',
  raised: 'drop-shadow-ticket-raised-sm md:drop-shadow-ticket-raised',
};

// Classes por orientação. O raio vem de --tk-radius; o vão, de --tk-notch (utilitários em globals.css).
const HORIZONTAL = {
  wrapper: 'flex flex-col',
  head: 'tk-t rounded-tl-(--tk-radius) rounded-tr-(--tk-radius)',
  stub: 'tk-b rounded-br-(--tk-radius) rounded-bl-(--tk-radius)',
};
const VERTICAL = {
  wrapper: 'flex flex-row',
  head: 'tk-l rounded-tl-(--tk-radius) rounded-bl-(--tk-radius)',
  stub: 'tk-r justify-center rounded-tr-(--tk-radius) rounded-br-(--tk-radius)',
};
/*
 * Vertical que vira horizontal (o canhoto desce) quando o PRÓPRIO cartão é mais estreito que o
 * breakpoint, só com classes. Container query: o wrapper é o container, a camada de dentro troca a
 * direção. Pelo viewport não dá: com a nav de 236px e os respiros, a largura do cartão não segue a
 * da janela.
 * - 600px = soma das bases do Detalhe (3 1 380px + 1 1 220px), lidas como border-box.
 * - 720px = o mesmo Detalhe lido como no protótipo: as bases lá são content-box, então cada metade
 *   soma os respiros 30+30 (440 + 280). É onde o protótipo quebra a linha; o Detalhe usa este.
 * - 744px = bases do cartão de erro (ErrorPage: 400 + 200 em content-box, com respiros 40/32 dos
 *   lados = 480 + 264).
 * Dois conjuntos escritos por extenso: o Tailwind só gera as classes que encontra literais no código.
 */
export type TicketBreakpoint = 600 | 720 | 744;

const RESPONSIVE: Record<
  TicketBreakpoint,
  {
    wrapper: string;
    head: string;
    stub: string;
    split: { head: string; stub: string };
    hideAtWide: string;
    showAtWide: string;
  }
> = {
  600: {
    wrapper: 'flex flex-col @min-[600px]:flex-row',
    head: 'tk-t rounded-tl-(--tk-radius) rounded-tr-(--tk-radius) @min-[600px]:tk-l @min-[600px]:rounded-tr-none @min-[600px]:rounded-bl-(--tk-radius)',
    stub: 'tk-b rounded-br-(--tk-radius) rounded-bl-(--tk-radius) @min-[600px]:tk-r @min-[600px]:justify-center @min-[600px]:rounded-bl-none @min-[600px]:rounded-tr-(--tk-radius)',
    split: { head: '@min-[600px]:flex-[3_1_0%]', stub: '@min-[600px]:flex-[1_1_0%]' },
    hideAtWide: '@min-[600px]:hidden',
    showAtWide: 'hidden @min-[600px]:block',
  },
  720: {
    wrapper: 'flex flex-col @min-[720px]:flex-row',
    head: 'tk-t rounded-tl-(--tk-radius) rounded-tr-(--tk-radius) @min-[720px]:tk-l @min-[720px]:rounded-tr-none @min-[720px]:rounded-bl-(--tk-radius)',
    stub: 'tk-b rounded-br-(--tk-radius) rounded-bl-(--tk-radius) @min-[720px]:tk-r @min-[720px]:justify-center @min-[720px]:rounded-bl-none @min-[720px]:rounded-tr-(--tk-radius)',
    split: { head: '@min-[720px]:flex-[3_1_0%]', stub: '@min-[720px]:flex-[1_1_0%]' },
    hideAtWide: '@min-[720px]:hidden',
    showAtWide: 'hidden @min-[720px]:block',
  },
  744: {
    wrapper: 'flex flex-col @min-[744px]:flex-row',
    head: 'tk-t rounded-tl-(--tk-radius) rounded-tr-(--tk-radius) @min-[744px]:tk-l @min-[744px]:rounded-tr-none @min-[744px]:rounded-bl-(--tk-radius)',
    stub: 'tk-b rounded-br-(--tk-radius) rounded-bl-(--tk-radius) @min-[744px]:tk-r @min-[744px]:justify-center @min-[744px]:rounded-bl-none @min-[744px]:rounded-tr-(--tk-radius)',
    split: { head: '@min-[744px]:flex-[3_1_0%]', stub: '@min-[744px]:flex-[1_1_0%]' },
    hideAtWide: '@min-[744px]:hidden',
    showAtWide: 'hidden @min-[744px]:block',
  },
};

const VERTICAL_SPLIT = { head: 'flex-[3_1_0%]', stub: 'flex-[1_1_0%]' };

type TicketCardProps = Omit<HTMLAttributes<HTMLElement>, 'children'> & {
  orientation: 'horizontal' | 'vertical';
  /**
   * Só para `vertical`: abaixo de `breakpoint` de largura do cartão (container query, não viewport)
   * o canhoto desce e o cartão fica horizontal. O wrapper vira `@container` (inline-size): sua
   * largura passa a vir do pai, não do conteúdo.
   */
  responsive?: boolean;
  /** Largura do cartão (px) a partir da qual o responsivo fica vertical. Detalhe 720, erro 744. */
  breakpoint?: TicketBreakpoint;
  /** Raio dos cantos externos (px). Detalhe e Home 18, erro 20, resumo da Nova reserva 16. */
  radius?: number;
  /** Raio do vão semicircular do picote (px). */
  notchRadius?: number;
  shadow: TicketShadow;
  /** Recuo da linha tracejada horizontal em relação aos vãos (px): 14, ou 18 no resumo. */
  perforationInset?: number;
  head: ReactNode;
  stub: ReactNode;
  /**
   * Flex e paddings das metades; substituem a proporção padrão 3:1 do vertical. No responsivo,
   * use a mesma variante de container do `breakpoint` (ex.: ErrorTicket, com 744,
   * "@min-[744px]:flex-[3_1_480px]" e "@min-[744px]:flex-[1_1_264px]").
   */
  headClassName?: string;
  stubClassName?: string;
  as?: 'section' | 'div' | 'article';
};

/**
 * Cartão de embarque (v3.3): duas metades brancas com máscara radial que corta um quarto de círculo
 * nos cantos da borda do picote; juntas formam o vão semicircular transparente (mostra a foto ou o
 * fundo atrás). Nada de bolinhas pintadas. Linha do picote: 2px tracejada #E1E6EF.
 */
export function TicketCard({
  orientation,
  responsive = false,
  breakpoint = 600,
  radius = 18,
  notchRadius = 10,
  shadow,
  perforationInset = 14,
  head,
  stub,
  headClassName,
  stubClassName,
  as: Tag = 'section',
  className,
  style,
  ...rest
}: TicketCardProps) {
  const wide = RESPONSIVE[breakpoint];
  const layout = orientation === 'horizontal' ? HORIZONTAL : responsive ? wide : VERTICAL;
  const showHorizontalLine = orientation === 'horizontal' || responsive;
  const showVerticalLine = orientation === 'vertical';
  // Proporção do Detalhe (3:1) quando o chamador não define o flex das metades.
  const split = orientation === 'horizontal' ? undefined : responsive ? wide.split : VERTICAL_SPLIT;
  const headFlex = headClassName ?? split?.head;
  const stubFlex = stubClassName ?? split?.stub;

  const vars = {
    '--tk-radius': `${radius}px`,
    '--tk-notch': `${notchRadius}px`,
    '--tk-inset': `${perforationInset}px`,
    ...style,
  } as CSSProperties;

  return (
    <Tag
      {...rest}
      style={vars}
      className={cx('relative', responsive && '@container', SHADOWS[shadow], className)}
    >
      {/* Camada de layout: filha do container, então pode reagir à largura do cartão. */}
      <div className={layout.wrapper}>
        <div data-ticket-half="head" className={cx('flex min-w-0 flex-col', layout.head, headFlex)}>
          {head}
        </div>
        <div
          data-ticket-half="stub"
          className={cx('relative flex min-w-0 flex-col', layout.stub, stubFlex)}
        >
          {showHorizontalLine && (
            <div
              aria-hidden="true"
              data-perforation="horizontal"
              className={cx(
                'mx-(--tk-inset) border-t-2 border-dashed border-border',
                responsive && wide.hideAtWide,
              )}
            />
          )}
          {showVerticalLine && (
            <span
              aria-hidden="true"
              data-perforation="vertical"
              className={cx(
                'absolute top-4 bottom-4 -left-px border-l-2 border-dashed border-border',
                responsive && wide.showAtWide,
              )}
            />
          )}
          {stub}
        </div>
      </div>
    </Tag>
  );
}
