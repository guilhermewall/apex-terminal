import { randomInt } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { CodeGenerator } from '../../domain/reservation/application/services/code-generator';

/** Sem I, O, 0 e 1 (ambíguos): o mesmo alfabeto que o ReservationCode aceita. */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

@Injectable()
export class RandomCodeGenerator extends CodeGenerator {
  generate(): string {
    let tail = '';
    for (let i = 0; i < 4; i += 1) tail += ALPHABET[randomInt(ALPHABET.length)];
    return `APX-${tail}`;
  }
}
