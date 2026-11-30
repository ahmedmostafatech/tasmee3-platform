import { z } from 'zod';

const envSchema = z.object({
  VITE_SUPABASE_URL: z.string().url('VITE_SUPABASE_URL must be a valid URL'),
  VITE_SUPABASE_ANON_KEY: z.string().min(10, 'VITE_SUPABASE_ANON_KEY is required'),
});

export type Env = z.infer<typeof envSchema>;

function parseEnv(): { success: true; data: Env } | { success: false; errors: string[] } {
  const result = envSchema.safeParse({
    VITE_SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL,
    VITE_SUPABASE_ANON_KEY: import.meta.env.VITE_SUPABASE_ANON_KEY,
  });

  if (!result.success) {
    const errorKeys = result.error.errors.map((e) => e.path.join('.') || 'Unknown environment variable');
    return {
      success: false,
      errors: Array.from(new Set(errorKeys)),
    };
  }

  return {
    success: true,
    data: result.data,
  };
}

export const envCheck = parseEnv();
export const env = envCheck.success ? envCheck.data : ({} as Env);
