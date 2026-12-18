import { Inject, Injectable } from '@nestjs/common';
import type { Env } from './env.schema';

export const ENV_VALUES = Symbol('ENV_VALUES');

@Injectable()
export class EnvService {
  constructor(@Inject(ENV_VALUES) private readonly values: Env) {}

  get<K extends keyof Env>(key: K): Env[K] {
    return this.values[key];
  }
}
