/**
 * Logo do protótipo: "A" de traço único, ponto latão no vértice e wordmark "apex terminal".
 * `tone="light"` é para fundos navy (wordmark branco), `tone="dark"` para fundos claros.
 */
export function Logo({
  tone = 'dark',
  className,
}: {
  tone?: 'light' | 'dark';
  className?: string;
}) {
  const light = tone === 'light';
  return (
    <span
      className={`inline-flex items-center gap-2.5 ${light ? 'text-white' : 'text-navy'} ${className ?? ''}`}
    >
      <svg width="30" height="30" viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <path
          d="M5 28 L16 5 L25 23 L8 23"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="16" cy="5" r="2.4" fill="var(--color-brass)" />
      </svg>
      <span className="text-[22px] font-semibold tracking-[-0.02em]">apex</span>
      <span className={`text-[15px] ${light ? 'text-link-light' : 'text-ink-secondary'}`}>
        terminal
      </span>
    </span>
  );
}
