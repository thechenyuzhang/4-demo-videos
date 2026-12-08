"use client";

import { useState, useTransition } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Heart } from "lucide-react";
import { toast } from "sonner";
import { toggleLike } from "@/app/actions";
import { cn, compactNumber } from "@/lib/utils";

export const TASTE_EVENT = "vibe:taste-updated";

const BURST = Array.from({ length: 8 }, (_, i) => {
  const a = (i / 8) * Math.PI * 2;
  return { x: Math.cos(a), y: Math.sin(a), c: ["#FF3D7F", "#FF8A3D", "#7C5CFF", "#FFD23D"][i % 4] };
});

/** Heart with a springy burst; toggles like via Server Action and nudges the recommender UI. */
export function LikeButton({
  postId,
  liked: initialLiked,
  count: initialCount,
  size = "sm",
  className,
  onChange,
}: {
  postId: string;
  liked: boolean;
  count: number;
  size?: "sm" | "lg";
  className?: string;
  onChange?: (liked: boolean, count: number) => void;
}) {
  const [liked, setLiked] = useState(initialLiked);
  const [count, setCount] = useState(initialCount);
  const [burst, setBurst] = useState(0);
  const [, start] = useTransition();
  const [prevProps, setPrevProps] = useState({ initialLiked, initialCount });
  if (prevProps.initialLiked !== initialLiked || prevProps.initialCount !== initialCount) {
    setPrevProps({ initialLiked, initialCount });
    setLiked(initialLiked);
    setCount(initialCount);
  }

  const click = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const next = !liked;
    setLiked(next);
    setCount((c) => c + (next ? 1 : -1));
    if (next) setBurst((b) => b + 1);
    start(async () => {
      const res = await toggleLike(postId);
      if (!res.ok) {
        setLiked(!next);
        setCount((c) => c + (next ? -1 : 1));
        toast.error(res.error);
        return;
      }
      setCount(res.likeCount);
      onChange?.(res.liked, res.likeCount);
      window.dispatchEvent(new CustomEvent(TASTE_EVENT, { detail: { postId, liked: res.liked } }));
    });
  };

  const big = size === "lg";
  return (
    <button
      onClick={click}
      data-demo={`like-${postId}`}
      data-liked={liked}
      aria-pressed={liked}
      aria-label={liked ? "取消点赞" : "点赞"}
      className={cn(
        "group/like relative inline-flex items-center gap-1 font-semibold tabular-nums transition-colors",
        big ? "h-11 rounded-full bg-white px-4 text-sm shadow-[var(--shadow-sticker)]" : "text-xs",
        liked ? "text-pink" : "text-ink-soft hover:text-pink",
        className,
      )}
    >
      <span className="relative grid place-items-center">
        <motion.span key={`h${burst}`} initial={burst ? { scale: 0.4 } : false} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 600, damping: 12 }}>
          <Heart className={cn(big ? "size-5" : "size-4", liked && "fill-pink")} strokeWidth={2.4} />
        </motion.span>
        <AnimatePresence>
          {burst > 0 && liked && (
            <motion.span key={`b${burst}`} className="pointer-events-none absolute inset-0" initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: 0.7, delay: 0.25 }}>
              <motion.span
                className="absolute inset-[-6px] rounded-full border-2 border-pink"
                initial={{ scale: 0.3, opacity: 1 }}
                animate={{ scale: 1.6, opacity: 0 }}
                transition={{ duration: 0.5 }}
              />
              {BURST.map((p, i) => (
                <motion.span
                  key={i}
                  className="absolute top-1/2 left-1/2 size-1.5 rounded-full"
                  style={{ backgroundColor: p.c }}
                  initial={{ x: "-50%", y: "-50%", scale: 1 }}
                  animate={{ x: `calc(-50% + ${p.x * (big ? 22 : 16)}px)`, y: `calc(-50% + ${p.y * (big ? 22 : 16)}px)`, scale: 0 }}
                  transition={{ duration: 0.6, ease: "easeOut" }}
                />
              ))}
            </motion.span>
          )}
        </AnimatePresence>
      </span>
      <span>{compactNumber(count)}</span>
    </button>
  );
}
