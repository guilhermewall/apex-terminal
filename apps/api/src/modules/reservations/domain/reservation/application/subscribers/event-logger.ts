/** Porta mínima de log dos handlers: o domínio não depende de pino. */
export interface EventLogger {
  info(meta: object): void;
  debug(meta: object, message?: string): void;
}
