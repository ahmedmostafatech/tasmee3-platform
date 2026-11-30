import React from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface SpinnerProps extends React.HTMLAttributes<HTMLDivElement> {
  size?: 'sm' | 'md' | 'lg';
  theme?: 'kid' | 'staff';
}

export const Spinner: React.FC<SpinnerProps> = ({
  size = 'md',
  theme = 'staff',
  className,
  ...props
}) => {
  const sizeClasses = {
    sm: 'w-4 h-4',
    md: 'w-6 h-6',
    lg: 'w-10 h-10',
  };

  return (
    <div
      className={cn('inline-flex items-center justify-center', className)}
      {...props}
    >
      <Loader2
        className={cn(
          'animate-spin',
          sizeClasses[size],
          theme === 'kid' ? 'text-kid-primary' : 'text-staff-primary'
        )}
      />
    </div>
  );
};
