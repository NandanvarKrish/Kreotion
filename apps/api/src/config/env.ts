import os from 'node:os';
import path from 'node:path';
import { z } from 'zod';

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().trim().min(1).default('127.0.0.1'),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),
  KREOTION_VAULT_PATH: z
    .string()
    .trim()
    .min(1)
    .default(path.join(os.homedir(), 'KreotionVault')),
});

export type ApiEnv = Omit<z.infer<typeof EnvSchema>, 'HOST'> & {
  HOST?: string;
};

export function loadEnv(): ApiEnv {
  return EnvSchema.parse(process.env);
}
