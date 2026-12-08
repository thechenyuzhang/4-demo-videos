"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { motion } from "motion/react";
import { useCompletion } from "@ai-sdk/react";
import { Sparkles, Loader2, Send, MapPin, UserPlus, Check, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import type { MatchData } from "@/lib/types";
import { openConversation, toggleFollow } from "@/app/actions";
import { UserAvatar } from "@/components/common/user-avatar";
import { InterestChip } from "@/components/common/interest-chip";
import { Button } from "@/components/ui/button";

export function MatchRing({ percent, size = 64 }: { percent: number; size?: number }) {
  const r = size / 2 - 5;
  const c = 2 * Math.PI * r;
  const id = `g${size}`;
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FF3D7F" />
            <stop offset="50%" stopColor="#FF8A3D" />
            <stop offset="100%" stopColor="#7C5CFF" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#F1EDE6" strokeWidth={6} fill="none" />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={`url(#${id})`}
          strokeWidth={6}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - percent / 100) }}
          transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      <span className="absolute inset-0 grid place-items-center font-display text-base font-black text-ink">{percent}%</span>
    </div>
  );
}

export function MatchCard({ m, index }: { m: MatchData; index: number }) {
  const [following, setFollowing] = useState(m.following);
  const [pending, start] = useTransition();
  const ice = useCompletion({
    api: "/api/ai/icebreaker",
    streamProtocol: "text",
    id: `ice-${m.user.id}`,
    onError: () => toast.error("破冰话术生成失败，请确认本地 Ollama 已启动"),
  });
  const done = !!ice.completion && !ice.isLoading;
  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.06, type: "spring", stiffness: 200, damping: 24 }}
      className="flex flex-col rounded-[28px] bg-white p-5 shadow-[var(--shadow-soft)] transition-shadow hover:shadow-[var(--shadow-lift)]"
      data-demo={`match-card-${m.user.handle}`}
    >
      <div className="flex items-start gap-4">
        <Link href={`/u/${m.user.handle}`}>
          <UserAvatar src={m.user.avatar} name={m.user.name} size={64} ring />
        </Link>
        <div className="min-w-0 flex-1">
          <Link href={`/u/${m.user.handle}`} className="font-display text-lg font-extrabold hover:text-pink">
            {m.user.name}
          </Link>
          <p className="text-xs font-semibold text-violet">{m.user.title}</p>
          <p className="mt-0.5 flex items-center gap-1 text-xs text-ink-faint">
            <MapPin className="size-3" /> {m.user.city}
          </p>
        </div>
        <div className="flex flex-col items-center">
          <MatchRing percent={m.percent} />
          <span className="mt-0.5 text-[10px] font-bold text-ink-faint">同频指数</span>
        </div>
      </div>
      <p className="mt-3 line-clamp-2 text-sm text-ink-soft">{m.user.bio}</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {m.shared.map((t) => (
          <InterestChip key={t} tag={t} size="sm" active />
        ))}
        {m.user.interests
          .filter((i) => !m.shared.includes(i))
          .map((t) => (
            <InterestChip key={t} tag={t} size="sm" />
          ))}
      </div>
      {m.shared.length > 0 && <p className="mt-2 text-[11px] font-semibold text-pink">✨ {m.shared.length} 个共同兴趣：{m.shared.join("、")}</p>}

      <div className="mt-4 flex-1 rounded-2xl bg-candy-soft p-3.5" data-demo={`icebreaker-${m.user.handle}`} data-state={ice.isLoading ? "streaming" : done ? "done" : "idle"}>
        <p className="flex items-center justify-between text-xs font-bold text-ink-soft">
          <span className="flex items-center gap-1">
            <Sparkles className="size-3.5 text-pink" /> AI 破冰话术
          </span>
          {done && (
            <button onClick={() => ice.complete(m.user.id)} className="flex items-center gap-0.5 text-ink-faint hover:text-pink">
              <RefreshCw className="size-3" /> 换一句
            </button>
          )}
        </p>
        {ice.completion ? (
          <p className="mt-1.5 text-sm leading-relaxed text-ink">
            {ice.completion}
            {ice.isLoading && <span className="ml-0.5 inline-block h-4 w-0.5 animate-pulse bg-pink align-middle" />}
          </p>
        ) : (
          <button onClick={() => ice.complete(m.user.id)} disabled={ice.isLoading} data-demo={`gen-icebreaker-${m.user.handle}`} className="mt-1.5 flex items-center gap-1.5 text-sm font-bold text-pink hover:underline disabled:opacity-60">
            {ice.isLoading ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />} 根据你们的共同点生成开场白
          </button>
        )}
      </div>
      <div className="mt-3 flex gap-2">
        <Button
          variant="soft"
          onClick={() =>
            start(async () => {
              const r = await toggleFollow(m.user.id);
              if (r.ok) setFollowing(r.following);
            })
          }
          disabled={pending}
        >
          {following ? <Check /> : <UserPlus />} {following ? "已关注" : "关注"}
        </Button>
        <form action={openConversation.bind(null, m.user.id, ice.completion || "")} className="flex-1">
          <Button type="submit" variant="candy" className="w-full" disabled={ice.isLoading} data-demo={`say-hi-${m.user.handle}`}>
            <Send /> 打个招呼
          </Button>
        </form>
      </div>
    </motion.div>
  );
}
