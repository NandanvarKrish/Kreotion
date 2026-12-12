import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { ApiEnv } from '../config/env.js';

export type SupabaseApiClientFactory = (env: ApiEnv) => SupabaseClient | null;

export function createPublicSupabaseClient(env: ApiEnv): SupabaseClient | null {
  const supabaseKey = env.SUPABASE_ANON_KEY ?? env.SUPABASE_PUBLISHABLE_KEY;
  if (!env.SUPABASE_URL || !supabaseKey) {
    return null;
  }

  return createClient(env.SUPABASE_URL, supabaseKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
