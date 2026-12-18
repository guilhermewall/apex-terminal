import { describe, expect, it } from 'vitest';
import { makeReadSideWorld } from '@test/support/read-side-world';
import { ResourceNotFoundError } from './errors/resource-not-found.error';
import { GetResourceUseCase } from './get-resource.use-case';

describe('GetResourceUseCase', () => {
  it('encontra por slug', async () => {
    const w = makeReadSideWorld();
    const resource = w.addResource({ slug: 'hangar-3' });

    const result = await new GetResourceUseCase(w.resources).execute({ idOrSlug: 'hangar-3' });

    expect(result.isRight()).toBe(true);
    expect((result.value as { resource: unknown }).resource).toBe(resource);
  });

  it('encontra por id', async () => {
    const w = makeReadSideWorld();
    const resource = w.addResource({ slug: 'hangar-3' });

    const result = await new GetResourceUseCase(w.resources).execute({
      idOrSlug: resource.id.toString(),
    });

    expect(result.isRight()).toBe(true);
  });

  it('devolve ResourceNotFoundError quando não existe', async () => {
    const w = makeReadSideWorld();

    const result = await new GetResourceUseCase(w.resources).execute({ idOrSlug: 'nope' });

    expect(result.isLeft()).toBe(true);
    expect(result.value).toBeInstanceOf(ResourceNotFoundError);
  });
});
