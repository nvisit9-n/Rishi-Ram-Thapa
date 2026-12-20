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
      initial={{ opacity: 0, y: 24, scale: 0.985, filter: 'blur(7px)' }}
      whileInView={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
      viewport={{ once: true, amount: 0.18, margin: '0px 0px -5% 0px' }}
      transition={{
        duration: 0.72,
        delay: Math.min(delay, 0.16),
        ease: CORPORATE_EASE,
      }}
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
      initial={{ opacity: 0, y: 22, scale: 0.975, filter: 'blur(5px)' }}
      whileInView={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
      viewport={{ once: true, amount: 0.14 }}
      whileHover={{ y: -7, scale: 1.015, transition: { duration: 0.24, ease: CORPORATE_EASE } }}
      transition={{
        duration: 0.62,
        delay: Math.min(index * 0.075, 0.3),
        ease: CORPORATE_EASE,
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
