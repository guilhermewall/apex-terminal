import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'apex:isPublic';

/** Isenta a rota (ou o controller) do JwtAuthGuard global. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
