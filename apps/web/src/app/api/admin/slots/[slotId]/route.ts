import { runAdminMutation } from '@/lib/admin/mutation-route';
import { removeSlot } from '@/lib/admin/slot-mutations';

/**
 * "Remover slot": o slot vem do caminho; o corpo traz `date`, `resourceId`, `start` e `end`, para
 * o painel voltar ao novo slot no mesmo lugar (Ruling R14).
 */
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ slotId: string }> },
) {
  const { slotId } = await params;
  return runAdminMutation(request, removeSlot, { slotId });
}
