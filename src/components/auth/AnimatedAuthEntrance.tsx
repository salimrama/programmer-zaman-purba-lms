"use client";

import type { ReactNode } from "react";
import { MotionConfig, motion, useReducedMotion } from "framer-motion";

export function AnimatedAuthEntrance({ children }: { children: ReactNode }) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        initial={
          shouldReduceMotion ? false : { opacity: 0, y: 16, scale: 0.985 }
        }
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{
          duration: shouldReduceMotion ? 0 : 0.4,
          ease: "easeOut",
        }}
      >
        {children}
      </motion.div>
    </MotionConfig>
  );
}
