import os from 'node:os';
import path from 'node:path';
import { z } from 'zod';

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  KREOTION_VAULT_PATH: z
    .string()
    .trim()
    .min(1)
    .default(path.join(os.homedir(), 'KreotionVault')),
});

export type ApiEnv = z.infer<typeof EnvSchema>;

export function loadEnv(): ApiEnv {
  return EnvSchema.parse(process.env);
}
