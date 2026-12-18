const HOUR_MS = 3_600_000;

/** R2: cancelamento só até 4h antes do início (limite inclusivo). */
export const CANCELLATION_DEADLINE_MS = 4 * HOUR_MS;

/** R3: o check-in abre 2h antes do início (limite inclusivo) e fecha no fim do slot (exclusivo). */
export const CHECK_IN_OPENS_BEFORE_MS = 2 * HOUR_MS;
