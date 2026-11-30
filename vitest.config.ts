import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    exclude: ['**/node_modules/**', '**/e2e/**', '**/*.spec.ts'],
    pool: 'threads',
    poolOptions: {
      threads: {
        singleThread: true,
      },
    },
  },
  resolve: {
    alias: {
      'https://esm.sh/@supabase/supabase-js@2.49.1': '@supabase/supabase-js',
      'https://deno.land/x/zod@v3.22.4/mod.ts': 'zod',
      'https://deno.land/std@0.168.0/http/server.ts': path.resolve(__dirname, './supabase/functions/_tests/server.ts'),
      '@': path.resolve(__dirname, './src'),
    },
  },
});
