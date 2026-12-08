import { requireUser } from "@/lib/session";
import { getCircles } from "@/lib/queries";
import { CircleCard } from "@/components/circles/circle-card";
import { WithRail } from "@/components/shell/right-rail";

export const metadata = { title: "兴趣圈" };

export default async function CirclesPage() {
  const user = await requireUser();
  const all = getCircles(user.id);
  const mine = all.filter((c) => c.joined);
  const discover = all.filter((c) => !c.joined).sort((a, b) => (b.similarity ?? 0) - (a.similarity ?? 0));
  return (
    <WithRail userId={user.id}>
      <div className="pt-4 md:pt-6">
        <p className="text-sm font-bold text-pink">兴趣圈 · Circles</p>
        <h1 className="font-display text-3xl font-black tracking-tight md:text-4xl">
          找到你的<span className="text-candy">小宇宙</span> 🪐
        </h1>
        <p className="mt-1 text-ink-soft">每个圈子都有一位 AI 圈主，懂行、有梗、24 小时在线。</p>
        {mine.length > 0 && (
          <section className="mt-8">
            <h2 className="mb-3 font-display text-lg font-extrabold">我加入的 · {mine.length}</h2>
            <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
              {mine.map((c) => (
                <CircleCard key={c.id} c={c} />
              ))}
            </div>
          </section>
        )}
        <section className="mt-8">
          <h2 className="mb-3 font-display text-lg font-extrabold">为你推荐 · 按兴趣契合度排序</h2>
          <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
            {discover.map((c) => (
              <CircleCard key={c.id} c={c} />
            ))}
          </div>
        </section>
      </div>
    </WithRail>
  );
}
