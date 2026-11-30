import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ConfigErrorScreen } from '@/components/ConfigErrorScreen';

describe('ConfigErrorScreen', () => {
  it('renders missing environment variable names without exposing secrets', () => {
    const missing = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY'];
    render(<ConfigErrorScreen missingVars={missing} />);

    expect(screen.getByText('خطأ في إعدادات البيئة')).toBeInTheDocument();
    expect(screen.getByText('VITE_SUPABASE_URL')).toBeInTheDocument();
    expect(screen.getByText('VITE_SUPABASE_ANON_KEY')).toBeInTheDocument();
  });
});
