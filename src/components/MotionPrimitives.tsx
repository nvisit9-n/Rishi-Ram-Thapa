import { ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';

export const CORPORATE_EASE = [0.22, 1, 0.36, 1] as const;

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
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 30 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: false, amount: 0.16, margin: '0px 0px -7% 0px' }}
      transition={{
        duration: reduceMotion ? 0 : 0.9,
        delay: Math.min(delay, 0.2),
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
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 28, rotateX: 5 }}
      whileInView={{ opacity: 1, y: 0, rotateX: 0 }}
      viewport={{ once: false, amount: 0.12 }}
      whileHover={reduceMotion ? undefined : {
        y: -8,
        transition: { type: 'spring', stiffness: 280, damping: 22 },
      }}
      transition={{
        duration: reduceMotion ? 0 : 0.78,
        delay: Math.min(index * 0.09, 0.36),
        ease: CORPORATE_EASE,
      }}
      style={{ transformPerspective: 900, transformOrigin: 'center bottom' }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
