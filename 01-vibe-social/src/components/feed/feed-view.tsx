"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Sparkles, RefreshCw, Info, Loader2, PartyPopper, Wand2 } from "lucide-react";
import { toast } from "sonner";
import type { PostCardData } from "@/lib/types";
import { Masonry, MasonrySkeleton } from "./masonry";
import { TASTE_EVENT } from "@/components/post/like-button";
import { useRealtime } from "@/components/realtime/realtime-provider";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { InterestChip } from "@/components/common/interest-chip";
import { cn } from "@/lib/utils";

type Tab = "foryou" | "following" | "hot";
const TABS: { key: Tab; label: string; emoji: string }[] = [
  { key: "foryou", label: "推荐", emoji: "✨" },
  { key: "following", label: "关注", emoji: "💞" },
  { key: "hot", label: "热门", emoji: "🔥" },
];

async function fetchFeed(tab: Tab, exclude: string[], limit = 12) {
  const res = await fetch("/api/feed", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tab, exclude, limit }) });
  if (!res.ok) throw new Error("加载失败");
  return (await res.json()) as { items: PostCardData[]; hasMore: boolean; tookMs: number };
}

export function FeedView({ initial, interests, userName }: { initial: PostCardData[]; interests: string[]; userName: string }) {
  const [tab, setTab] = useState<Tab>("foryou");
  const [items, setItems] = useState(initial);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [updated, setUpdated] = useState<null | "taste" | { title: string; author: string; similarity: number }>(null);
  const [reranking, setReranking] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);
  const state = useRef({ items, tab, loading, hasMore });
  useEffect(() => {
    state.current = { items, tab, loading, hasMore };
  });

  const loadMore = useCallback(async () => {
    const s = state.current;
    if (s.loading || !s.hasMore) return;
    setLoading(true);
    try {
      const res = await fetchFeed(s.tab, s.items.map((i) => i.id));
      setItems((cur) => [...cur, ...res.items.filter((n) => !cur.some((c) => c.id === n.id))]);
      setHasMore(res.hasMore);
    } catch {
      toast.error("加载失败，请稍后重试");
    } finally {
      setLoading(false);
    }
  }, []);

  // infinite scroll
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => entries[0].isIntersecting && loadMore(), { rootMargin: "600px" });
    io.observe(el);
    return () => io.disconnect();
  }, [loadMore]);

  const switchTab = async (t: Tab) => {
    if (t === tab) return;
    setTab(t);
    setSwitching(true);
    setUpdated(null);
    try {
      const res = await fetchFeed(t, []);
      setItems(res.items);
      setHasMore(res.hasMore);
    } finally {
      setSwitching(false);
    }
  };

  /** Re-rank with the freshly updated taste vector; cards spring to their new slots. */
  const rerank = async () => {
    setReranking(true);
    try {
      const res = await fetchFeed("foryou", [], Math.max(12, Math.min(state.current.items.length, 24)));
      window.scrollTo({ top: 0, behavior: "smooth" });
      setItems(res.items);
      setHasMore(res.hasMore);
      setUpdated(null);
      toast.success("已按你的最新喜好重新排序", { description: `混合推荐 + MMR 多样性重排 · ${res.tookMs} ms` });
    } finally {
      setReranking(false);
    }
  };

  useEffect(() => {
    const onTaste = () => state.current.tab === "foryou" && setUpdated((u) => (u && u !== "taste" ? u : "taste"));
    window.addEventListener(TASTE_EVENT, onTaste);
    return () => window.removeEventListener(TASTE_EVENT, onTaste);
  }, []);

  useRealtime((e) => {
    if (e.type === "feed-new" && state.current.tab === "foryou") setUpdated({ title: e.title, author: e.authorName, similarity: e.similarity });
  });

  return (
    <div className="pt-4 md:pt-6">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-ink-faint">Hi，{userName} 👋</p>
          <h1 className="font-display text-[28px] leading-tight font-extrabold tracking-tight md:text-[34px]">
            今天和谁<span className="text-candy">同频</span>？
          </h1>
        </div>
        <div className="relative flex rounded-full bg-white p-1 shadow-[var(--shadow-soft)]" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              data-demo={`feed-tab-${t.key}`}
              onClick={() => switchTab(t.key)}
              className={cn("relative rounded-full px-4 py-1.5 text-sm font-bold transition-colors", tab === t.key ? "text-white" : "text-ink-soft hover:text-ink")}
            >
              {tab === t.key && <motion.span layoutId="feed-tab" className="absolute inset-0 rounded-full bg-candy shadow-[var(--shadow-glow)]" transition={{ type: "spring", stiffness: 400, damping: 32 }} />}
              <span className="relative">
                {t.emoji} {t.label}
              </span>
            </button>
          ))}
        </div>
      </div>

      {tab === "foryou" && (
        <div className="mb-5 flex items-center gap-2 overflow-x-auto rounded-[22px] bg-white/70 p-2 pl-3 shadow-[var(--shadow-sticker)] scrollbar-none">
          <span className="flex shrink-0 items-center gap-1 text-xs font-bold text-ink-soft">
            <Sparkles className="size-3.5 text-pink" /> 你的兴趣 DNA
          </span>
          {interests.map((i) => (
            <InterestChip key={i} tag={i} size="sm" href={`/search?q=${encodeURIComponent(i)}`} />
          ))}
          <Popover>
            <PopoverTrigger asChild>
              <button data-demo="algo-info" className="ml-auto flex shrink-0 items-center gap-1 rounded-full bg-accent px-2.5 py-1 text-[11px] font-bold text-violet">
                <Info className="size-3.5" /> 推荐原理
              </button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-[340px] rounded-3xl border-0 p-5 shadow-[var(--shadow-lift)]">
              <p className="mb-2 font-display text-base font-bold">混合推荐 Hybrid Recommender</p>
              <div className="space-y-1.5 text-xs text-ink-soft">
                {[
                  ["语义相似度", 56, "兴趣向量 · 帖子 embedding 余弦"],
                  ["新鲜度", 16, "exp(−age / 72h)"],
                  ["互动热度", 14, "log(赞 + 2·藏 + 3·评)"],
                  ["关注关系", 8, "你关注的作者"],
                  ["兴趣圈", 6, "你加入的圈子"],
                ].map(([k, w, d]) => (
                  <div key={k as string}>
                    <div className="flex justify-between font-semibold text-ink">
                      <span>{k}</span>
                      <span>{w}%</span>
                    </div>
                    <div className="mt-0.5 h-1.5 rounded-full bg-muted">
                      <div className="h-full rounded-full bg-candy" style={{ width: `${(w as number) * 1.6}%` }} />
                    </div>
                    <p className="mt-0.5 text-[10.5px] text-ink-faint">{d}</p>
                  </div>
                ))}
                <p className="pt-1 leading-relaxed">
                  最后用 <b className="text-ink">MMR</b>（λ=0.72）去重排序，保证多样性。你每次点赞 / 收藏，兴趣向量都会实时更新（qwen3-embedding · 1024 维）。
                </p>
              </div>
            </PopoverContent>
          </Popover>
        </div>
      )}

      <AnimatePresence>
        {updated && (
          <motion.div
            initial={{ opacity: 0, y: -16, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -16, scale: 0.95 }}
            className="sticky top-16 z-30 mb-4 flex justify-center md:top-4"
          >
            <button
              onClick={rerank}
              data-demo="feed-updated"
              className="glass flex items-center gap-2 rounded-full border border-white px-4 py-2 text-sm font-bold text-ink shadow-[var(--shadow-lift)] transition-transform hover:scale-[1.03]"
            >
              {reranking ? <Loader2 className="size-4 animate-spin text-pink" /> : updated === "taste" ? <Wand2 className="size-4 text-pink" /> : <Sparkles className="size-4 text-pink" />}
              {updated === "taste" ? (
                <span>推荐已根据你的喜好更新</span>
              ) : (
                <span className="max-w-[420px] truncate">
                  新笔记：{updated.author}「{updated.title}」· 与你相似度 {updated.similarity.toFixed(2)}
                </span>
              )}
              <span className="flex items-center gap-1 rounded-full bg-candy px-2.5 py-0.5 text-xs text-white">
                <RefreshCw className="size-3" /> 刷新
              </span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {switching ? (
        <MasonrySkeleton />
      ) : items.length === 0 ? (
        <EmptyState tab={tab} />
      ) : (
        <Masonry items={items} />
      )}

      <div ref={sentinel} className="h-px" />
      <div className="flex justify-center py-8 text-sm text-ink-faint">
        {loading ? (
          <span className="flex items-center gap-2">
            <Loader2 className="size-4 animate-spin text-pink" /> 正在为你挑选更多同频内容…
          </span>
        ) : !hasMore && items.length > 0 ? (
          <span className="flex items-center gap-2" data-demo="feed-end">
            <PartyPopper className="size-4 text-orange" /> 你已经看完全部 {items.length} 篇笔记啦，去创作一篇吧！
          </span>
        ) : null}
      </div>
    </div>
  );
}

function EmptyState({ tab }: { tab: Tab }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-[28px] bg-white py-16 text-center shadow-[var(--shadow-soft)]">
      <span className="text-5xl">{tab === "following" ? "💞" : "🌱"}</span>
      <p className="font-display text-lg font-bold">{tab === "following" ? "还没有关注任何人" : "暂时没有内容"}</p>
      <p className="text-sm text-ink-soft">{tab === "following" ? "去「找搭子」认识和你同频的人吧" : "稍后再来看看"}</p>
    </div>
  );
}
