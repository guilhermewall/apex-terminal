import { describe, expect, it } from 'vitest';
import { isLockTimeout, isOccupantViolation, isSlotOverlapViolation } from './prisma-errors';

const prismaUnknown = (message: string) =>
  Object.assign(new Error(message), { name: 'PrismaClientUnknownRequestError' });

describe('isSlotOverlapViolation', () => {
  it('reconhece pelo nome da constraint na mensagem (PrismaClientUnknownRequestError)', () => {
    const error = prismaUnknown(
      'Error occurred during query execution: PostgresError { code: "23P01", message: "conflicting key value violates exclusion constraint \\"slot_no_overlap\\"" }',
    );
    expect(isSlotOverlapViolation(error)).toBe(true);
  });

  it('reconhece a constraint no meta, mesmo sem a mensagem', () => {
    expect(
      isSlotOverlapViolation({
        code: 'P2010',
        meta: { code: '23P01', message: 'slot_no_overlap' },
      }),
    ).toBe(true);
  });

  it('um 23P01 de OUTRA constraint não é mapeado (SQLSTATE sozinho não basta)', () => {
    expect(
      isSlotOverlapViolation(
        prismaUnknown(
          'PostgresError { code: "23P01", message: "violates exclusion constraint \\"outra_exclusao\\"" }',
        ),
      ),
    ).toBe(false);
    expect(isSlotOverlapViolation(prismaUnknown('PostgresError { code: "23P01" }'))).toBe(false);
    expect(isSlotOverlapViolation({ code: '23P01', message: 'x' })).toBe(false);
    expect(isSlotOverlapViolation({ code: 'P2010', meta: { code: '23P01' }, message: 'x' })).toBe(
      false,
    );
  });

  it('reconhece a constraint pelo cause (erro embrulhado)', () => {
    expect(isSlotOverlapViolation({ message: 'falhou', cause: new Error('slot_no_overlap') })).toBe(
      true,
    );
  });

  it('não confunde outros erros', () => {
    expect(isSlotOverlapViolation(new Error('boom'))).toBe(false);
    expect(isSlotOverlapViolation({ code: 'P2002', meta: { target: ['code'] } })).toBe(false);
    expect(isSlotOverlapViolation(null)).toBe(false);
    expect(isSlotOverlapViolation(undefined)).toBe(false);
    expect(isSlotOverlapViolation('slot_no_overlap')).toBe(false);
  });
});

describe('isOccupantViolation', () => {
  it('reconhece P2002 com target slotId (índice parcial da R1)', () => {
    expect(isOccupantViolation({ code: 'P2002', meta: { target: ['slotId'] } })).toBe(true);
  });

  it('reconhece P2002 pelo nome do índice, em array ou string', () => {
    expect(
      isOccupantViolation({ code: 'P2002', meta: { target: 'reservation_one_occupant_per_slot' } }),
    ).toBe(true);
    expect(
      isOccupantViolation({
        code: 'P2002',
        meta: { target: ['reservation_one_occupant_per_slot'] },
      }),
    ).toBe(true);
  });

  it('P2002 em outra unique (código) não conta', () => {
    expect(isOccupantViolation({ code: 'P2002', meta: { target: ['code'] } })).toBe(false);
  });

  it('exige o código P2002', () => {
    expect(isOccupantViolation({ code: 'P2003', meta: { target: ['slotId'] } })).toBe(false);
    expect(isOccupantViolation(new Error('slotId'))).toBe(false);
    expect(isOccupantViolation(null)).toBe(false);
  });
});

describe('isLockTimeout', () => {
  it('reconhece o SQLSTATE 55P03 na mensagem de um erro do Prisma', () => {
    expect(
      isLockTimeout(
        prismaUnknown(
          'Error occurred during query execution: PostgresError { code: "55P03", message: "canceling statement due to lock timeout" }',
        ),
      ),
    ).toBe(true);
  });

  it('reconhece o 55P03 no code e no meta.code de um erro do Prisma', () => {
    const named = (extra: object) =>
      Object.assign(new Error('x'), { name: 'PrismaClientKnownRequestError' }, extra);
    expect(
      isLockTimeout(named({ code: 'P2010', meta: { code: '55P03', message: 'lock timeout' } })),
    ).toBe(true);
    expect(isLockTimeout(named({ code: '55P03' }))).toBe(true);
  });

  it('só vale para erros do Prisma: texto de usuário com "55P03" não conta', () => {
    expect(isLockTimeout(new Error('code: "55P03"'))).toBe(false);
    expect(isLockTimeout({ code: '55P03' })).toBe(false);
    expect(isLockTimeout({ message: '/55P03', name: 'NotFoundException' })).toBe(false);
    expect(isLockTimeout(Object.assign(new Error('Cannot GET /55P03'), { status: 404 }))).toBe(
      false,
    );
  });

  it('não confunde com outros erros do Prisma', () => {
    expect(isLockTimeout(prismaUnknown('connection refused'))).toBe(false);
    expect(isLockTimeout(prismaUnknown('code: "23P01" slot_no_overlap'))).toBe(false);
    expect(isLockTimeout(null)).toBe(false);
    expect(isLockTimeout('55P03')).toBe(false);
  });
});
