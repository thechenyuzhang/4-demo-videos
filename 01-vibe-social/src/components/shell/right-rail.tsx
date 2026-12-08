import Link from "next/link";
import { Flame, ArrowUpRight } from "lucide-react";
import { getCircles, getMatches, getTrendingTags } from "@/lib/queries";
import { emojiFor } from "@/lib/interests";
import { UserAvatar } from "@/components/common/user-avatar";

/** Desktop right rail: trending tags, circles for you, people who vibe with you. */
export function RightRail({ userId }: { userId: string }) {
  const tags = getTrendingTags(8);
  const circles = getCircles(userId)
    .filter((c) => !c.joined)
    .sort((a, b) => (b.similarity ?? 0) - (a.similarity ?? 0))
    .slice(0, 3);
  const matches = getMatches(userId, 3);
  return (
    <aside className="sticky top-0 hidden h-dvh w-[300px] shrink-0 flex-col gap-4 overflow-y-auto py-6 scrollbar-none xl:flex">
      <section className="rounded-[26px] bg-white p-5 shadow-[var(--shadow-soft)]">
        <h3 className="mb-3 flex items-center gap-1.5 font-display text-base font-bold">
          <Flame className="size-4 text-orange" /> 热门话题
        </h3>
        <ol className="space-y-1">
          {tags.map((t, i) => (
            <li key={t.tag}>
              <Link href={`/search?q=${encodeURIComponent(t.tag)}`} className="group flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-muted/70">
                <span className={`w-4 text-center font-display text-sm font-extrabold ${i < 3 ? "text-candy" : "text-ink-faint"}`}>{i + 1}</span>
                <span className="flex-1 truncate text-sm font-semibold">
                  {emojiFor(t.tag)} #{t.tag}
                </span>
                <span className="text-[11px] text-ink-faint">{t.posts} 篇</span>
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <section className="rounded-[26px] bg-white p-5 shadow-[var(--shadow-soft)]">
        <h3 className="mb-3 flex items-center justify-between font-display text-base font-bold">
          推荐兴趣圈
          <Link href="/circles" className="text-xs font-semibold text-ink-faint hover:text-pink">全部</Link>
        </h3>
        <div className="space-y-2.5">
          {circles.map((c) => (
            <Link key={c.id} href={`/circles/${c.slug}`} className="group flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={c.cover} alt="" className="size-11 rounded-2xl object-cover shadow-[var(--shadow-sticker)]" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold group-hover:text-pink">
                  {c.emoji} {c.name}
                </p>
                <p className="text-[11px] text-ink-faint">
                  {c.memberCount} 位成员 · 契合度 {Math.round((c.similarity ?? 0) * 100)}%
                </p>
              </div>
              <ArrowUpRight className="size-4 text-ink-faint transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-pink" />
            </Link>
          ))}
        </div>
      </section>

      <section className="rounded-[26px] bg-candy-soft p-5 shadow-[var(--shadow-soft)]">
        <h3 className="mb-3 flex items-center justify-between font-display text-base font-bold">
          和你同频的人
          <Link href="/match" className="text-xs font-semibold text-ink-soft hover:text-pink">找搭子</Link>
        </h3>
        <div className="space-y-3">
          {matches.map((m) => (
            <Link key={m.user.id} href={`/u/${m.user.handle}`} className="flex items-center gap-3">
              <UserAvatar src={m.user.avatar} name={m.user.name} size={40} ring />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold">{m.user.name}</p>
                <p className="truncate text-[11px] text-ink-soft">{m.shared.length ? `共同兴趣 · ${m.shared.slice(0, 2).join("、")}` : m.user.city}</p>
              </div>
              <span className="rounded-full bg-white px-2 py-0.5 font-display text-xs font-extrabold text-pink shadow-[var(--shadow-sticker)]">{m.percent}%</span>
            </Link>
          ))}
        </div>
      </section>
      <p className="px-2 text-[11px] leading-relaxed text-ink-faint">
        同频 Vibe · 本地 AI 驱动（Ollama · Qwen3）<br />Next.js 16 · AI SDK · SQLite
      </p>
    </aside>
  );
}

export function WithRail({ userId, children }: { userId: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-6">
      <div className="min-w-0 flex-1">{children}</div>
      <RightRail userId={userId} />
    </div>
  );
}
