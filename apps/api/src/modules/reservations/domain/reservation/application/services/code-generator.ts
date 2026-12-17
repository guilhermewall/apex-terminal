/** Porta: gera candidatos a código de reserva (`APX-XXXX`). A unicidade é checada pelo use case. */
export abstract class CodeGenerator {
  abstract generate(): string;
}
