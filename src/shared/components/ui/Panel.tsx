import type { PropsWithChildren } from 'react';
import { cn } from '@/shared/utils/cn';

type PanelProps = PropsWithChildren<{
  className?: string;
}>;

export function Panel({ children, className }: PanelProps) {
  return <section className={cn('glass-panel p-4', className)}>{children}</section>;
}
