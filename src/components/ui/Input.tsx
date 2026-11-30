import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const inputVariants = cva(
  'w-full transition-all focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50',
  {
    variants: {
      theme: {
        kid: 'rounded-kid border-2 border-amber-200 bg-white px-6 py-4 text-2xl font-kid text-kid-ink focus-visible:border-kid-primary focus-visible:ring-kid-primary/20 placeholder:text-slate-400',
        staff: 'rounded-staff border border-staff-border bg-white px-3.5 py-2 text-base font-staff text-staff-ink focus-visible:border-staff-primary focus-visible:ring-staff-primary/20 placeholder:text-slate-400 dark:bg-staff-dark-surface dark:border-staff-dark-border dark:text-staff-dark-ink',
      },
    },
    defaultVariants: {
      theme: 'kid',
    },
  }
);

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement>,
    VariantProps<typeof inputVariants> {}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, theme, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(inputVariants({ theme, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Input.displayName = 'Input';
