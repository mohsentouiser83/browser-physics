import { motion } from 'framer-motion';
import type { HTMLMotionProps } from 'framer-motion';
import { cn } from '@/shared/utils/cn';

type ButtonProps = HTMLMotionProps<'button'> & {
  variant?: 'primary' | 'secondary' | 'ghost';
};

export function Button({
  children,
  className,
  variant = 'ghost',
  onClick,
  ...props
}: ButtonProps) {
  return (
    <motion.button
      whileHover={{ y: -1 }}
      whileTap={{ scale: 0.98 }}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition-colors',
        variant === 'primary'
          ? 'border-accent/30 bg-accent text-white shadow-[0_14px_30px_rgba(99,102,241,0.25)]'
          : variant === 'secondary'
            ? 'border-cyan-200/20 bg-cyan-200/10 text-cyan-50 hover:bg-cyan-200/16'
            : 'border-border text-secondary hover:text-primary bg-white/[0.03] hover:bg-white/[0.06]',
        className,
      )}
      onClick={onClick}
      {...props}
    >
      {children}
    </motion.button>
  );
}
