import { cn } from '@/shared/utils/cn';

type StatusPillProps = {
  children: string;
  tone?: 'default' | 'accent';
};

export function StatusPill({ children, tone = 'default' }: StatusPillProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-medium',
        tone === 'accent'
          ? 'border-accent/30 bg-accent-soft text-accent'
          : 'border-border bg-white/[0.03] text-secondary',
      )}
    >
      {children}
    </span>
  );
}
