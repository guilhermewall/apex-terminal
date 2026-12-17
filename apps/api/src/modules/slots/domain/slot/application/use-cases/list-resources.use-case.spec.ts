import { describe, expect, it } from 'vitest';
import { makeReadSideWorld } from '@test/support/read-side-world';
import { ListResourcesUseCase } from './list-resources.use-case';

describe('ListResourcesUseCase', () => {
  it('lista todos os recursos ordenados por tipo e nome', async () => {
    const w = makeReadSideWorld();
    w.addResource({ slug: 'hangar-3', name: 'Hangar 3', type: 'HANGAR' });
    w.addResource({ slug: 'gate-b', name: 'Portão B', type: 'GATE' });
    w.addResource({ slug: 'gate-a', name: 'Portão A', type: 'GATE' });

    const result = await new ListResourcesUseCase(w.resources).execute({});

    expect(result.isRight()).toBe(true);
    expect(result.value).toMatchObject({
      resources: [{ slug: 'gate-a' }, { slug: 'gate-b' }, { slug: 'hangar-3' }],
    });
  });

  it('filtra por tipo', async () => {
    const w = makeReadSideWorld();
    w.addResource({ slug: 'hangar-3', type: 'HANGAR' });
    w.addResource({ slug: 'gate-a', name: 'Portão A', type: 'GATE' });

    const result = await new ListResourcesUseCase(w.resources).execute({ type: 'GATE' });

    expect(result.value).toMatchObject({ resources: [{ slug: 'gate-a' }] });
  });
});
