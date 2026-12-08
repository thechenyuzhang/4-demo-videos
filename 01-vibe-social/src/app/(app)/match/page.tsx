import { requireUser } from "@/lib/session";
import { getMatches } from "@/lib/queries";
import { MatchCard } from "@/components/match/match-card";

export const metadata = { title: "找搭子" };

export default async function MatchPage() {
  const user = await requireUser();
  const matches = getMatches(user.id, 10);
  return (
    <div className="pt-4 md:pt-6">
      <div className="relative overflow-hidden rounded-[30px] bg-ink p-7 text-white shadow-[var(--shadow-lift)]">
        <div className="pointer-events-none absolute -top-20 -right-10 size-72 rounded-full bg-pink/40 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 size-72 rounded-full bg-violet/40 blur-3xl" />
        <p className="relative text-sm font-bold text-orange">找搭子 · AI Match</p>
        <h1 className="relative mt-1 font-display text-3xl font-black md:text-4xl">
          和你<span className="text-candy">同频</span>的人，都在这里
        </h1>
        <p className="relative mt-2 max-w-2xl text-sm text-white/70">
          同频指数 = 兴趣向量余弦相似度（75%）+ 兴趣标签 Jaccard 重合度（25%）。你的每一次点赞和收藏都会让匹配更准；再让 AI 帮你写一句不尴尬的开场白。
        </p>
      </div>
      <div className="mt-6 grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
        {matches.map((m, i) => (
          <MatchCard key={m.user.id} m={m} index={i} />
        ))}
      </div>
    </div>
  );
}
