import * as contracts from '@apex/contracts';
import { $Enums } from '@prisma/client';
import { describe, expect, it } from 'vitest';

describe('enums do Prisma espelham @apex/contracts', () => {
  it.each([
    ['Role', $Enums.Role, contracts.Role],
    ['ReservationStatus', $Enums.ReservationStatus, contracts.ReservationStatus],
    ['ResourceType', $Enums.ResourceType, contracts.ResourceType],
    ['ActorKind', $Enums.ActorKind, contracts.ActorKind],
  ] as const)('%s', (_name, prismaEnum, contract) => {
    expect(Object.values(prismaEnum).sort()).toEqual([...contract.options].sort());
  });
});
