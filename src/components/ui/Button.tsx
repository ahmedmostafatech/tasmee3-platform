import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 select-none active:translate-y-0.5',
  {
    variants: {
      theme: {
        kid: 'rounded-kid font-kid shadow-kid active:shadow-kid-pressed text-xl md:text-2xl min-h-[64px] px-8 py-4',
        staff: 'rounded-staff font-staff shadow-sm text-base min-h-[44px] px-4 py-2',
      },
      variant: {
        primary: '',
        secondary: '',
        outline: '',
        ghost: 'shadow-none active:translate-y-0',
        danger: '',
      },
    },
    compoundVariants: [
      // Kid theme variants
      {
        theme: 'kid',
        variant: 'primary',
        className: 'bg-kid-primary text-white hover:bg-kid-primary-pressed focus-visible:ring-kid-primary',
      },
      {
        theme: 'kid',
        variant: 'secondary',
        className: 'bg-kid-teal text-white hover:opacity-90 focus-visible:ring-kid-teal',
      },
      {
        theme: 'kid',
        variant: 'outline',
        className: 'border-2 border-kid-ink text-kid-ink bg-white hover:bg-slate-50',
      },
      {
        theme: 'kid',
        variant: 'danger',
        className: 'bg-kid-gentle-error text-white hover:opacity-90',
      },

      // Staff theme variants
      {
        theme: 'staff',
        variant: 'primary',
        className: 'bg-staff-primary text-white hover:bg-indigo-700 focus-visible:ring-staff-primary',
      },
      {
        theme: 'staff',
        variant: 'secondary',
        className: 'bg-staff-accent text-white hover:opacity-90 focus-visible:ring-staff-accent',
      },
      {
        theme: 'staff',
        variant: 'outline',
        className: 'border border-staff-border bg-white text-staff-ink hover:bg-slate-50 dark:bg-staff-dark-surface dark:border-staff-dark-border dark:text-staff-dark-ink',
      },
      {
        theme: 'staff',
        variant: 'danger',
        className: 'bg-staff-danger text-white hover:bg-red-700',
      },
    ],
    defaultVariants: {
      theme: 'kid',
      variant: 'primary',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, theme, variant, ...props }, ref) => {
    return (
      <button
        className={cn(buttonVariants({ theme, variant, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';
