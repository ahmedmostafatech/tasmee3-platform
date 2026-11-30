import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Button } from '@/components/ui/Button';

describe('Button component', () => {
  it('renders kid theme button correctly', () => {
    render(<Button theme="kid">ابدأ التدريب</Button>);
    const btn = screen.getByRole('button', { name: 'ابدأ التدريب' });
    expect(btn).toBeInTheDocument();
    expect(btn.className).toContain('font-kid');
  });

  it('renders staff theme button correctly', () => {
    render(<Button theme="staff">حفظ الدرس</Button>);
    const btn = screen.getByRole('button', { name: 'حفظ الدرس' });
    expect(btn).toBeInTheDocument();
    expect(btn.className).toContain('font-staff');
  });
});
