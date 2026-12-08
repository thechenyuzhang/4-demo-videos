"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { useCompletion } from "@ai-sdk/react";
import { Search, Loader2, Sparkles, Brain } from "lucide-react";
import { toast } from "sonner";
import type { PostCardData, UserLite } from "@/lib/types";
import { Masonry, MasonrySkeleton } from "@/components/feed/masonry";
import { UserAvatar } from "@/components/common/user-avatar";

type Result = {
  query: string;
  posts: PostCardData[];
  users: { user: UserLite & { bio: string; interests: string[] }; sim: number }[];
  circles: { circle: { id: string; slug: string; name: string; emoji: string; cover: string; description: string }; sim: number }[];
  tookMs: number;
};

const EXAMPLES = ["适合周末一个人去的安静咖啡馆", "新手第一次徒步去哪", "胶片相机入门推荐", "养猫新手要准备什么", "朋友聚会玩什么桌游", "AI 绘画提示词技巧"];

export function SearchView({ initialQuery }: { initialQuery: string }) {
  const [q, setQ] = useState(initialQuery);
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(!!initialQuery.trim());
  const answer = useCompletion({ api: "/api/ai/search-summary", streamProtocol: "text", onError: () => {} });
  const { complete } = answer;

  /** Fetch ranked results; state is only touched after the network round-trip. */
  const fetchResults = useCallback(async (term: string) => {
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(term)}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setResult(json);
    } catch (e) {
      toast.error((e as Error).message || "搜索失败");
    } finally {
      setLoading(false);
    }
  }, []);

  const run = (query: string) => {
    const term = query.trim();
    if (!term) return;
    setQ(term);
    setLoading(true);
    window.history.replaceState(null, "", `/search?q=${encodeURIComponent(term)}`);
    void complete(term);
    void fetchResults(term);
  };

  // A query in the URL (?q=…) runs once on mount; the ref guards React's dev double-invoke.
  const ranInitial = useRef(false);
  useEffect(() => {
    const term = initialQuery.trim();
    if (!term || ranInitial.current) return;
    ranInitial.current = true;
    void complete(term);
    void fetchResults(term);
  }, [initialQuery, complete, fetchResults]);

  return (
    <div className="pt-4 md:pt-6">
      <div className="relative overflow-hidden rounded-[30px] bg-white p-6 shadow-[var(--shadow-soft)]">
        <div className="pointer-events-none absolute -top-24 -right-16 size-64 rounded-full bg-violet/15 blur-3xl" />
        <p className="relative text-sm font-bold text-pink">语义搜索 · Semantic Search</p>
        <h1 className="relative font-display text-3xl font-black tracking-tight">用一句话，描述你想找的</h1>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run(q);
          }}
          className="relative mt-4 flex items-center gap-2 rounded-full bg-muted p-1.5 pl-5 focus-within:bg-white focus-within:ring-2 focus-within:ring-pink/40"
        >
          <Search className="size-5 text-ink-faint" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="比如：适合周末一个人去的安静咖啡馆"
            data-demo="search-input"
            className="h-11 flex-1 bg-transparent text-base outline-none"
          />
          <button type="submit" data-demo="search-submit" className="flex h-11 items-center gap-1.5 rounded-full bg-candy px-5 font-bold text-white shadow-[var(--shadow-glow)]">
            {loading ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />} 搜索
          </button>
        </form>
        <div className="relative mt-3 flex flex-wrap gap-1.5">
          {EXAMPLES.map((ex) => (
            <button key={ex} onClick={() => run(ex)} className="rounded-full bg-muted px-3 py-1 text-xs font-semibold text-ink-soft hover:bg-accent hover:text-violet">
              {ex}
            </button>
          ))}
        </div>
      </div>

      {(answer.completion || answer.isLoading) && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="ring-candy mt-5 rounded-[24px] bg-white p-5 shadow-[var(--shadow-soft)]" data-demo="search-answer" data-state={answer.isLoading ? "streaming" : "done"}>
          <p className="flex items-center gap-1.5 text-xs font-bold text-violet">
            <Brain className="size-4" /> AI 解读 · 基于检索到的笔记生成（RAG）
          </p>
          <p className="mt-2 text-[15px] leading-relaxed">
            {answer.completion || <span className="text-ink-faint">正在阅读最相关的笔记…</span>}
            {answer.isLoading && <span className="ml-0.5 inline-block h-4 w-0.5 animate-pulse bg-pink align-middle" />}
          </p>
        </motion.div>
      )}

      {loading && !result && (
        <div className="mt-6">
          <MasonrySkeleton />
        </div>
      )}

      {result && (
        <div className="mt-6 space-y-8" data-demo="search-results">
          <p className="text-xs font-semibold text-ink-faint">
            「{result.query}」· query embedding → 余弦相似度 + 关键词加权 · {result.tookMs} ms
          </p>
          {(result.circles.length > 0 || result.users.length > 0) && (
            <div className="grid gap-4 lg:grid-cols-2">
              <section className="rounded-[24px] bg-white p-4 shadow-[var(--shadow-soft)]">
                <h2 className="mb-2 font-display font-extrabold">相关兴趣圈</h2>
                {result.circles.map((c) => (
                  <Link key={c.circle.id} href={`/circles/${c.circle.slug}`} className="flex items-center gap-3 rounded-2xl p-2 hover:bg-muted/70">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={c.circle.cover} alt="" className="size-11 rounded-xl object-cover" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold">
                        {c.circle.emoji} {c.circle.name}
                      </p>
                      <p className="truncate text-xs text-ink-faint">{c.circle.description}</p>
                    </div>
                    <SimBadge v={c.sim} />
                  </Link>
                ))}
              </section>
              <section className="rounded-[24px] bg-white p-4 shadow-[var(--shadow-soft)]">
                <h2 className="mb-2 font-display font-extrabold">可能同频的人</h2>
                {result.users.map((u) => (
                  <Link key={u.user.id} href={`/u/${u.user.handle}`} className="flex items-center gap-3 rounded-2xl p-2 hover:bg-muted/70">
                    <UserAvatar src={u.user.avatar} name={u.user.name} size={44} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold">{u.user.name}</p>
                      <p className="truncate text-xs text-ink-faint">{u.user.interests.join(" · ")}</p>
                    </div>
                    <SimBadge v={u.sim} />
                  </Link>
                ))}
              </section>
            </div>
          )}
          <section>
            <h2 className="mb-3 font-display text-lg font-extrabold">相关笔记 · {result.posts.length}</h2>
            <Masonry items={result.posts} />
          </section>
        </div>
      )}
    </div>
  );
}

function SimBadge({ v }: { v: number }) {
  return <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 font-mono text-[11px] font-bold text-violet">{v.toFixed(2)}</span>;
}
