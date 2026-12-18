-- Defesa em profundidade: a causa existe se, e somente se, a reserva está cancelada.
-- O backfill da 0004 já garante isso para as linhas existentes; o banco passa a recusar o resto.
ALTER TABLE "Reservation"
  ADD CONSTRAINT "reservation_cancellation_cause_consistent"
  CHECK (("status" = 'CANCELLED') = ("cancellationCause" IS NOT NULL));
