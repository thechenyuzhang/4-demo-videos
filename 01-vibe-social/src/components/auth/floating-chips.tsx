"use client";

import { motion } from "motion/react";
import { INTERESTS } from "@/lib/interests";

export function FloatingChips() {
  const picks = INTERESTS.slice(0, 12);
  return (
    <div className="mt-8 flex max-w-lg flex-wrap gap-2.5">
      {picks.map((i, n) => (
        <motion.span
          key={i.name}
          initial={{ opacity: 0, y: 20, rotate: 0 }}
          animate={{ opacity: 1, y: [0, -6, 0], rotate: (n % 2 ? 1 : -1) * (2 + (n % 3)) }}
          transition={{ opacity: { delay: n * 0.05 }, y: { duration: 3 + (n % 4) * 0.6, repeat: Infinity, ease: "easeInOut", delay: n * 0.2 }, rotate: { delay: n * 0.05 } }}
          className="rounded-full px-3.5 py-1.5 text-sm font-bold shadow-[var(--shadow-sticker)]"
          style={{ backgroundColor: `oklch(0.95 0.05 ${i.hue})`, color: `oklch(0.42 0.15 ${i.hue})` }}
        >
          {i.emoji} {i.name}
        </motion.span>
      ))}
    </div>
  );
}
