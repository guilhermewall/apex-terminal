import { describe, expect, it } from 'vitest';
import { makeResource } from '@test/factories/make-resource';
import { compareNamesPtBr, compareResources } from './compare-resources';

describe('compareResources', () => {
  it('ordena por tipo e depois por nome em pt-BR, com "Ágora" antes de "Aurora"', () => {
    const list = [
      makeResource({ type: 'VIP_LOUNGE', name: 'Aurora' }),
      makeResource({ type: 'VIP_LOUNGE', name: 'Ágora' }),
      makeResource({ type: 'HANGAR', name: 'Zeta' }),
      makeResource({ type: 'GATE', name: 'Portão' }),
    ].sort(compareResources);

    expect(list.map((r) => r.name)).toEqual(['Portão', 'Zeta', 'Ágora', 'Aurora']);
  });

  it('compareNamesPtBr ignora o acento na posição da letra', () => {
    expect(compareNamesPtBr('Ágora', 'Aurora')).toBeLessThan(0);
    expect(compareNamesPtBr('Zênite', 'Zulu')).toBeLessThan(0);
  });
});
