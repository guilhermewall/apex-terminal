-- Causa do cancelamento explícita: antes o R12 era inferido de "cancelada sem ator".
CREATE TYPE "CancellationCause" AS ENUM ('USER', 'SLOT_CONFLICT');
ALTER TABLE "Reservation" ADD COLUMN "cancellationCause" "CancellationCause";

-- Backfill: sem ator era o cancelamento do sistema por conflito (a única ação sem ator até aqui).
UPDATE "Reservation"
SET "cancellationCause" = CASE WHEN "cancelledById" IS NULL THEN 'SLOT_CONFLICT' ELSE 'USER' END::"CancellationCause"
WHERE "status" = 'CANCELLED';
