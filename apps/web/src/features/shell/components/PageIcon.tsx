import {
  BookOpen,
  CheckSquare,
  Compass,
  Database,
  FileText,
  Layers,
  Rocket,
  Sparkles,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface PageIconProps {
  icon: string | null;
  className?: string;
}

export function PageIcon({ icon, className }: PageIconProps) {
  const iconClass = cn('h-4 w-4 shrink-0', className);

  switch (icon) {
    case 'compass':
      return <Compass className={iconClass} />;
    case 'layers':
      return <Layers className={iconClass} />;
    case 'rocket':
      return <Rocket className={iconClass} />;
    case 'database':
      return <Database className={iconClass} />;
    case 'book-open':
      return <BookOpen className={iconClass} />;
    case 'check-square':
      return <CheckSquare className={iconClass} />;
    case 'sparkles':
      return <Sparkles className={iconClass} />;
    case 'file-text':
    case null:
      return <FileText className={iconClass} />;
    default:
      return (
        <span className={cn('inline-flex items-center justify-center text-sm', className)}>
          {icon}
        </span>
      );
  }
}
