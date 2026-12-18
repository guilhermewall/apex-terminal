import { z } from 'zod';
import { ResourceType } from './enums';

export const resourceResponse = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  type: ResourceType,
  capacity: z.number().nullable(),
  capacityLabel: z.string().nullable(),
  location: z.string(),
  description: z.string(),
  amenities: z.array(z.string()),
  coverImage: z.string(),
  gallery: z.array(z.string()),
});
export type ResourceResponse = z.infer<typeof resourceResponse>;
