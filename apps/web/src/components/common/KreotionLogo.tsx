import { cn } from '@/lib/utils';

interface KreotionLogoProps {
  size?: 'sm' | 'md';
  className?: string;
}

export function KreotionLogo({ size = 'md', className }: KreotionLogoProps) {
  return (
    <div
      className={cn(
        'flex shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground shadow-subtle',
        size === 'sm' ? 'h-5 w-5 text-[11px]' : 'h-6 w-6 text-xs',
        className,
      )}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className={size === 'sm' ? 'h-3 w-3' : 'h-3.5 w-3.5'}
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M6 4v16" />
        <path d="M18 4L9.5 12 18 20" />
      </svg>
    </div>
  );
}
