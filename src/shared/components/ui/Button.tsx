import { motion } from 'framer-motion';
import type { HTMLMotionProps } from 'framer-motion';
import { getAudioManager } from '@/audio/audio-manager';
import { cn } from '@/shared/utils/cn';

type ButtonProps = HTMLMotionProps<'button'> & {
  variant?: 'primary' | 'ghost';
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
          : 'border-border bg-white/[0.03] text-secondary hover:bg-white/[0.06] hover:text-primary',
        className,
      )}
      onClick={(event) => {
        if (!props.disabled) {
          getAudioManager().play('ui-click');
        }
        onClick?.(event);
      }}
      {...props}
    >
      {children}
    </motion.button>
  );
}
