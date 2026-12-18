-- Idempotência: a linha passa a existir ANTES da resposta (estado in_progress), porque o
-- INSERT ... ON CONFLICT DO NOTHING na chave primária (userId, key) é o que serializa chamadas
-- paralelas com a mesma chave. Por isso status e corpo da resposta ficam anuláveis até a conclusão.
ALTER TABLE "IdempotencyKey" ADD COLUMN "state" TEXT NOT NULL DEFAULT 'completed';
ALTER TABLE "IdempotencyKey" ALTER COLUMN "state" DROP DEFAULT;
ALTER TABLE "IdempotencyKey" ALTER COLUMN "responseStatus" DROP NOT NULL;
ALTER TABLE "IdempotencyKey" ALTER COLUMN "responseBody" DROP NOT NULL;

-- Só 'in_progress' pode não ter resposta; 'completed' sempre carrega status e corpo.
ALTER TABLE "IdempotencyKey" ADD CONSTRAINT idempotency_state_valid CHECK (
  ("state" = 'in_progress')
  OR ("state" = 'completed' AND "responseStatus" IS NOT NULL AND "responseBody" IS NOT NULL)
);
