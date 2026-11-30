import React from 'react';
import { cn } from '@/lib/utils';

export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  theme?: 'kid' | 'staff';
}

export const Skeleton: React.FC<SkeletonProps> = ({
  className,
  theme = 'staff',
  ...props
}) => {
  return (
    <div
      className={cn(
        'animate-pulse bg-slate-200 dark:bg-slate-700',
        theme === 'kid' ? 'rounded-kid' : 'rounded-staff',
        className
      )}
      {...props}
    />
  );
};
