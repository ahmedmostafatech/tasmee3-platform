import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const cardVariants = cva('bg-white transition-all', {
  variants: {
    theme: {
      kid: 'rounded-kid shadow-kid border-2 border-amber-100 p-6 md:p-8',
      staff: 'rounded-staff shadow-sm border border-staff-border p-5 dark:bg-staff-dark-surface dark:border-staff-dark-border',
    },
  },
  defaultVariants: {
    theme: 'kid',
  },
});

export interface CardProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof cardVariants> {}

export const Card = React.forwardRef<HTMLDivElement, CardProps>(
  ({ className, theme, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={cn(cardVariants({ theme, className }))}
        {...props}
      />
    );
  }
);
Card.displayName = 'Card';
