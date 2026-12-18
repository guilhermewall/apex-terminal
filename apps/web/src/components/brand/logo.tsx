/**
 * Logo do protótipo: "A" de traço único (a perna direita vira a barra), ponto latão no vértice e
 * wordmark "apex" 600 + "terminal" em cinza. SVG exato de docs/design/design-tokens.md.
 *
 * - `variant="dark"`: fundos claros (nav lateral): "A" e "apex" em navy, "terminal" secundário.
 * - `variant="light"`: fundos navy (login, header mobile, rodapé): branco e "terminal" #C7D3E8.
 * - `size`: `sm` header mobile (24px, respiro 7px: MobileHome, MobileLogin, MobileList),
 *   `footer` rodapé mobile (24px, respiro 8px: MobileHome), `footerWide` rodapé desktop (28px,
 *   "apex" 21px: Home), `md` nav lateral (26px), `lg` login e Home (30px).
 * - `terminal={false}`: só "A" + "apex", como no header do MobileList.
 */
const SIZES = {
  sm: { mark: 24, gap: 'gap-[7px]', apex: 'text-[19px]', terminal: 'text-sm' },
  footer: { mark: 24, gap: 'gap-2', apex: 'text-[19px]', terminal: 'text-sm' },
  footerWide: { mark: 28, gap: 'gap-2.5', apex: 'text-[21px]', terminal: 'text-[15px]' },
  md: { mark: 26, gap: 'gap-2', apex: 'text-xl', terminal: 'text-sm' },
  lg: { mark: 30, gap: 'gap-2.5', apex: 'text-[22px]', terminal: 'text-[15px]' },
} as const;

export function Logo({
  variant = 'dark',
  size = 'md',
  terminal = true,
  className,
}: {
  variant?: 'light' | 'dark';
  size?: keyof typeof SIZES;
  terminal?: boolean;
  className?: string;
}) {
  const light = variant === 'light';
  const s = SIZES[size];
  return (
    <span
      className={`inline-flex items-center ${s.gap} ${light ? 'text-white' : 'text-navy'} ${className ?? ''}`}
    >
      <svg width={s.mark} height={s.mark} viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <path
          d="M5 28 L16 5 L25 23 L8 23"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="16" cy="5" r="2.4" fill="var(--color-brass)" />
      </svg>
      <span className={`${s.apex} font-semibold tracking-[-0.02em]`}>apex</span>
      {terminal && (
        <>
          {' '}
          <span className={`${s.terminal} ${light ? 'text-link-light' : 'text-ink-secondary'}`}>
            terminal
          </span>
        </>
      )}
    </span>
  );
}
