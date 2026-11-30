import { createClient } from '@supabase/supabase-js';
import { env, envCheck } from './env';

export const supabase = envCheck.success
  ? createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, {
      auth: {
        storageKey: 'tasmee3-auth',
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      },
    })
  : null;
