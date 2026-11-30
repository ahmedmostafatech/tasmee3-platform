import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2',
  {
    variants: {
      theme: {
        kid: 'rounded-full px-4 py-1 text-lg font-kid border-2',
        staff: 'rounded-full px-2.5 py-0.5 text-xs font-staff border',
      },
      variant: {
        default: 'border-transparent bg-slate-900 text-slate-50',
        secondary: 'border-transparent bg-slate-100 text-slate-900',
        success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
        warning: 'border-amber-200 bg-amber-50 text-amber-800',
        danger: 'border-rose-200 bg-rose-50 text-rose-800',
        outline: 'text-slate-950 dark:text-slate-50',
      },
    },
    defaultVariants: {
      theme: 'staff',
      variant: 'default',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

export const Badge: React.FC<BadgeProps> = ({
  className,
  theme,
  variant,
  ...props
}) => {
  return (
    <div className={cn(badgeVariants({ theme, variant }), className)} {...props} />
  );
};
