'use client';

import { useSearchParams } from 'next/navigation';
import { cx } from '@/components/ui/cx';
import { type AxisPosition, type ProposalBoard, proposalOverlay } from '@/lib/admin/board';
import { type BoardSelection, parseBoardQuery } from '@/lib/admin/board-query';

const at = (b: AxisPosition) => ({ left: `${b.leftPct}%`, width: `${b.widthPct}%` });

/** O que a página sabe da proposta: o padrão sem novo slot na URL e o "agora" do servidor. */
export type LiveProposalProps = {
  /**
   * A proposta quando a URL não traz um novo slot: a seleção `new` já reconciliada pela página, ou,
   * sem seleção no desktop, a janela que o painel sugere (o mapa e o formulário concordam). Null
   * com um slot selecionado.
   */
  fallback: BoardSelection | null;
  /** ISO do servidor: horário no passado fica vermelho, como no formulário. */
  now: string | null;
  /**
   * O início e o fim crus que a página leu da URL (`rawTimes`). Se a URL ao vivo traz outros, o
   * formulário os reescreveu, e eles mandam (válidos ou não). Sem isto, qualquer horário na URL
   * conta como editado.
   */
  rendered?: { start: string | null; end: string | null };
};

/**
 * Bloco tracejado do novo slot numa trilha do mapa (AdminSlots.dc.html:290-291) e o anel vermelho
 * no slot que ele sobrepõe. Client Component porque segue a URL ao vivo: o formulário reescreve
 * início e fim com `history.replaceState` (sem buscar a página, para não remontar a região e tirar
 * o foco de quem digita), e `useSearchParams` acompanha. A régua é `proposalOverlay`, a mesma do
 * formulário. A proposta não é clicável (pointer-events: none, :291): é uma imagem com nome para
 * o leitor de tela, fora da ordem de foco; o anel é decorativo (o aria do bloco não muda).
 */
export function LiveProposal({
  board,
  resourceId,
  fallback,
  now,
  rendered,
}: LiveProposalProps & { board: ProposalBoard; resourceId: string }) {
  const params = useSearchParams();
  const instant = now ? new Date(now) : undefined;
  const query = parseBoardQuery(Object.fromEntries(params.entries()), instant ?? new Date());
  const requested = query.selection.kind === 'new' ? query.selection : null;
  const live =
    requested &&
    query.date === board.date &&
    (requested.resourceId === null ||
      board.resources.some(({ resource }) => resource.id === requested.resourceId))
      ? requested
      : null;
  // Horário editado no formulário (a URL ao vivo difere do que a página leu): a URL manda, e o
  // inválido (fim antes do início) não desenha nada (AdminSlots.dc.html:290, `!badOrder`), em vez
  // de voltar à seleção velha do servidor. Sem edição, a URL ruim cai na janela que o painel
  // sugere, a mesma que o formulário mostra.
  const edited =
    (params.has('start') || params.has('end')) &&
    (!rendered || params.get('start') !== rendered.start || params.get('end') !== rendered.end);
  const selection = edited ? live : (live ?? fallback);
  const overlay = selection && proposalOverlay(board, selection, instant);
  if (!overlay || overlay.resourceId !== resourceId) return null;
  const { proposal, clash } = overlay;
  return (
    <>
      {clash && (
        <span
          data-conflict-ring
          aria-hidden="true"
          style={at(clash)}
          className="pointer-events-none absolute top-1 bottom-1 z-[1] box-border rounded-[7px] shadow-slot-conflict"
        />
      )}
      {proposal && (
        <div
          role="img"
          aria-label={proposal.aria}
          style={at(proposal)}
          className={cx(
            'pointer-events-none absolute top-0.5 bottom-0.5 z-[2] box-border rounded-lg border-[1.5px] border-dashed shadow-selected-ring',
            proposal.valid
              ? 'border-slot-proposed-ok bg-status-checked-in-bg/75'
              : 'border-slot-proposed-conflict bg-status-cancelled-bg/75',
          )}
        />
      )}
    </>
  );
}
