import { runAdminMutation } from '@/lib/admin/mutation-route';
import { createSlot } from '@/lib/admin/slot-mutations';

/** "Criar slot" do painel do admin: campos `date`, `resourceId`, `start`, `end` (Ruling R14). */
export function POST(request: Request) {
  return runAdminMutation(request, createSlot);
}
