"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { PostCardData } from "@/lib/types";
import { CARD_TEXT_HEIGHT, PostCard, PostCardSkeleton } from "@/components/post/post-card";

const GAP = 16;

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

export function columnsFor(width: number) {
  return width < 520 ? 2 : width < 980 ? 3 : 4;
}

/**
 * Absolutely-positioned masonry: card heights are known up-front (cover ratio + fixed text block),
 * so positions are deterministic and re-ranking animates every card to its new slot with a spring.
 */
export function Masonry({ items, minColumns }: { items: PostCardData[]; minColumns?: number }) {
  const [ref, width] = useWidth();
  const cols = Math.max(minColumns ?? 0, columnsFor(width));
  const colW = width ? (width - GAP * (cols - 1)) / cols : 0;

  const { positions, height } = useMemo(() => {
    const heights = new Array(cols).fill(0);
    const positions = new Map<string, { x: number; y: number; h: number }>();
    for (const it of items) {
      const c = heights.indexOf(Math.min(...heights));
      const h = Math.round(colW / it.coverRatio) + CARD_TEXT_HEIGHT;
      positions.set(it.id, { x: c * (colW + GAP), y: heights[c], h });
      heights[c] += h + GAP;
    }
    return { positions, height: Math.max(0, ...heights) };
  }, [items, cols, colW]);

  // avoid animating from (0,0) on first paint
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    if (width) {
      const t = setTimeout(() => setMounted(true), 50);
      return () => clearTimeout(t);
    }
  }, [width]);

  return (
    <div ref={ref} className="relative w-full" style={{ height }} data-demo="feed-grid">
      {width > 0 && (
        <AnimatePresence initial={false}>
          {items.map((it, i) => {
            const p = positions.get(it.id)!;
            return (
              <motion.div
                key={it.id}
                className="absolute top-0 left-0"
                style={{ width: colW }}
                initial={mounted ? { opacity: 0, x: p.x, y: p.y + 30, scale: 0.96 } : { opacity: 1, x: p.x, y: p.y, scale: 1 }}
                animate={{ opacity: 1, x: p.x, y: p.y, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.2 } }}
                transition={{ type: "spring", stiffness: 170, damping: 24, mass: 0.9, delay: mounted ? Math.min(i % 12, 8) * 0.025 : 0 }}
              >
                <PostCard post={it} width={colW} priority={i < 8} />
              </motion.div>
            );
          })}
        </AnimatePresence>
      )}
    </div>
  );
}

export function MasonrySkeleton({ count = 8 }: { count?: number }) {
  const ratios = [0.667, 1, 0.667, 1.5, 0.667, 1, 0.75, 0.667, 1.5, 1, 0.667, 1];
  return (
    <div className="columns-2 gap-4 sm:columns-3 2xl:columns-4">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="mb-4 break-inside-avoid">
          <PostCardSkeleton ratio={ratios[i % ratios.length]} />
        </div>
      ))}
    </div>
  );
}
