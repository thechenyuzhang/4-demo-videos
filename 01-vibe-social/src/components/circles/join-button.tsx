"use client";

import { useState, useTransition } from "react";
import { motion } from "motion/react";
import { Check, Plus, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { toggleJoinCircle } from "@/app/actions";
import { cn } from "@/lib/utils";

export function JoinButton({ circleId, slug, joined: initial, size = "md", onChange }: { circleId: string; slug: string; joined: boolean; size?: "sm" | "md"; onChange?: (joined: boolean) => void }) {
  const [joined, setJoined] = useState(initial);
  const [pending, start] = useTransition();
  const router = useRouter();
  const click = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    start(async () => {
      const res = await toggleJoinCircle(circleId);
      if (!res.ok) return void toast.error(res.error);
      setJoined(res.joined);
      onChange?.(res.joined);
      if (res.joined) toast.success("加入成功 🎉", { description: "圈子里的新内容会出现在你的推荐中" });
      router.refresh();
    });
  };
  return (
    <motion.button
      whileTap={{ scale: 0.92 }}
      onClick={click}
      disabled={pending}
      data-demo={`join-${slug}`}
      data-joined={joined}
      className={cn(
        "inline-flex items-center gap-1 rounded-full font-bold transition-all",
        size === "sm" ? "px-3 py-1 text-xs" : "px-5 py-2.5 text-sm",
        joined ? "bg-white/90 text-ink shadow-[var(--shadow-sticker)]" : "bg-candy text-white shadow-[var(--shadow-glow)] hover:brightness-105",
      )}
    >
      {pending ? <Loader2 className="size-4 animate-spin" /> : joined ? <Check className="size-4" strokeWidth={3} /> : <Plus className="size-4" strokeWidth={3} />}
      {joined ? "已加入" : "加入"}
    </motion.button>
  );
}
