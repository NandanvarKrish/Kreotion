import * as React from 'react';
import { cn } from '@/lib/utils';

export interface NavItemProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon?: React.ReactNode;
  label: string;
  active?: boolean;
  badge?: React.ReactNode;
  trailing?: React.ReactNode;
}

const NavItem = React.forwardRef<HTMLButtonElement, NavItemProps>(
  ({ className, icon, label, active = false, badge, trailing, ...props }, ref) => {
    return (
      <button
        ref={ref}
        type="button"
        className={cn(
          'group flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-[13px] font-medium transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          active
            ? 'bg-sidebar-active text-foreground'
            : 'text-sidebar-foreground hover:bg-sidebar-hover hover:text-foreground',
          className,
        )}
        {...props}
      >
        {icon && (
          <span
            className={cn(
              'flex h-4 w-4 shrink-0 items-center justify-center',
              active ? 'text-foreground' : 'text-sidebar-muted group-hover:text-foreground',
            )}
          >
            {icon}
          </span>
        )}
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {badge}
        {trailing}
      </button>
    );
  },
);
NavItem.displayName = 'NavItem';

export { NavItem };
