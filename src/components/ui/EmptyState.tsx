import React from 'react';
import { cn } from '@/lib/utils';

export interface EmptyStateProps extends React.HTMLAttributes<HTMLDivElement> {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  theme?: 'kid' | 'staff';
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
  theme = 'staff',
  className,
  ...props
}) => {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center p-8 border border-dashed rounded-xl',
        theme === 'kid'
          ? 'font-kid bg-amber-50/50 border-amber-200 rounded-kid p-12'
          : 'font-staff bg-slate-50/50 border-slate-200 rounded-staff dark:bg-slate-800/20 dark:border-staff-dark-border',
        className
      )}
      {...props}
    >
      {icon && <div className="mb-4 text-slate-400">{icon}</div>}
      <h3
        className={cn(
          'font-bold text-slate-800 dark:text-slate-200',
          theme === 'kid' ? 'text-2xl text-kid-ink' : 'text-lg'
        )}
      >
        {title}
      </h3>
      {description && (
        <p
          className={cn(
            'text-slate-500 mt-1 max-w-sm',
            theme === 'kid' ? 'text-lg' : 'text-sm'
          )}
        >
          {description}
        </p>
      )}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
};
