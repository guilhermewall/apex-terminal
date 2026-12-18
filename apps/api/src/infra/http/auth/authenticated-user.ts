import type { Actor } from '@/core/types/actor';

/** O que o JwtAuthGuard coloca em `request.user`. */
export type AuthenticatedUser = Actor & { name: string };
