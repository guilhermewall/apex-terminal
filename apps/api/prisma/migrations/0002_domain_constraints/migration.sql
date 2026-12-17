-- Garantias de domínio que o Prisma não expressa no schema.

-- R10: base para a exclusion constraint combinar igualdade (uuid) com intervalo.
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- A janela do slot precisa ter duração positiva.
ALTER TABLE "Slot" ADD CONSTRAINT slot_window_valid CHECK ("endsAt" > "startsAt");

-- R10: slots do mesmo recurso não se sobrepõem; intervalo semiaberto, então slots que só se tocam passam.
-- Slots removidos logicamente (deletedAt) não contam.
ALTER TABLE "Slot" ADD CONSTRAINT slot_no_overlap EXCLUDE USING gist ("resourceId" WITH =, tstzrange("startsAt","endsAt",'[)') WITH &&) WHERE ("deletedAt" IS NULL);

-- R1: no máximo um ocupante (CONFIRMED, CHECKED_IN ou COMPLETED) por slot; PENDING e CANCELLED não ocupam.
CREATE UNIQUE INDEX reservation_one_occupant_per_slot ON "Reservation" ("slotId") WHERE status IN ('CONFIRMED','CHECKED_IN','COMPLETED');
