import { ReactNode } from 'react';
import { motion } from 'motion/react';

export const CORPORATE_EASE = [0.16, 1, 0.3, 1] as const;

interface SectionRevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
}

export function SectionReveal({
  children,
  className = '',
  delay = 0,
}: SectionRevealProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.03 }}
      transition={{ duration: 0.38, delay: Math.min(delay, 0.15), ease: CORPORATE_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface StaggerItemProps {
  children: ReactNode;
  index?: number;
  className?: string;
}

export function StaggerItem({
  children,
  index = 0,
  className = '',
}: StaggerItemProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.03 }}
      transition={{
        duration: 0.34,
        delay: Math.min(index * 0.04, 0.16),
        ease: CORPORATE_EASE,
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
