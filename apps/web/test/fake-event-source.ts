/**
 * `EventSource` falso para os testes do tempo real: guarda as instâncias criadas e deixa o teste
 * disparar `open`, mensagens (`data:` sem nome), eventos com nome (`event: expired`) e `error`.
 * Instâncias fechadas não disparam mais nada, como no navegador.
 */
export class FakeEventSource {
  static instances: FakeEventSource[] = [];

  static reset() {
    FakeEventSource.instances = [];
  }

  static get last(): FakeEventSource {
    const last = FakeEventSource.instances.at(-1);
    if (!last) throw new Error('nenhum EventSource foi aberto');
    return last;
  }

  /** Abertos e ainda não fechados. */
  static get openCount(): number {
    return FakeEventSource.instances.filter((s) => !s.closed).length;
  }

  readonly url: string;
  closed = false;
  private listeners = new Map<string, Set<(event: Event) => void>>();

  constructor(url: string | URL) {
    this.url = String(url);
    FakeEventSource.instances.push(this);
  }

  addEventListener(type: string, listener: (event: Event) => void) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(listener);
  }

  removeEventListener(type: string, listener: (event: Event) => void) {
    this.listeners.get(type)?.delete(listener);
  }

  close() {
    this.closed = true;
  }

  private dispatch(type: string, event: Event) {
    if (this.closed) return;
    for (const listener of this.listeners.get(type) ?? []) listener(event);
  }

  emitOpen() {
    this.dispatch('open', new Event('open'));
  }

  emitMessage(data: unknown) {
    const text = typeof data === 'string' ? data : JSON.stringify(data);
    this.dispatch('message', new MessageEvent('message', { data: text }));
  }

  emitNamed(type: string, data = '') {
    this.dispatch(type, new MessageEvent(type, { data }));
  }

  emitError() {
    this.dispatch('error', new Event('error'));
  }
}
