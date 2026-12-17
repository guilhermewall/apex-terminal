import { CodeGenerator } from '@/modules/reservations/domain/reservation/application/services/code-generator';

/** Devolve os códigos da fila na ordem; esgotada a fila, repete o último. */
export class FakeCodeGenerator extends CodeGenerator {
  calls = 0;

  constructor(private readonly codes: string[] = ['APX-K7QM']) {
    super();
  }

  generate(): string {
    const code = this.codes[Math.min(this.calls, this.codes.length - 1)]!;
    this.calls += 1;
    return code;
  }
}
