import { redirect } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getCurrentUser } from "@/lib/session";
import { loginAs } from "@/app/actions";
import { Logo } from "@/components/common/logo";
import { UserAvatar } from "@/components/common/user-avatar";
import { InterestChip } from "@/components/common/interest-chip";
import { SignupCard } from "@/components/auth/signup-card";
import { FloatingChips } from "@/components/auth/floating-chips";

export const metadata = { title: "登录" };

export default async function LoginPage() {
  const me = await getCurrentUser();
  if (me?.onboarded) redirect("/");
  const people = db.select().from(schema.users).where(eq(schema.users.isSeed, true)).orderBy(asc(schema.users.createdAt)).all();
  const covers = db.select({ cover: schema.posts.cover }).from(schema.posts).limit(9).all();
  return (
    <div className="relative min-h-dvh overflow-hidden">
      <div className="pointer-events-none absolute -top-40 -left-40 size-[520px] rounded-full bg-pink/20 blur-3xl" />
      <div className="pointer-events-none absolute top-1/3 -right-40 size-[520px] rounded-full bg-violet/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 left-1/3 size-[420px] rounded-full bg-orange/20 blur-3xl" />
      <div className="relative mx-auto grid max-w-[1320px] gap-10 px-5 py-8 lg:grid-cols-[1.05fr_1fr] lg:py-14">
        <section className="flex flex-col">
          <Logo />
          <h1 className="mt-10 font-display text-5xl leading-[1.05] font-black tracking-tight md:text-6xl">
            找到和你
            <br />
            <span className="text-candy">同频</span>的人 ✨
          </h1>
          <p className="mt-5 max-w-md text-lg text-ink-soft">AI 原生兴趣社交平台：生成式 AI 内容创作 · 懂你的智能推荐 · 兴趣圈与找搭子。</p>
          <FloatingChips />
          <div className="mt-auto hidden grid-cols-3 gap-3 pt-8 lg:grid">
            {covers.slice(0, 6).map((c, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={c.cover}
                src={c.cover}
                alt=""
                className="h-36 w-full rounded-[22px] object-cover shadow-[var(--shadow-soft)]"
                style={{ transform: `rotate(${[-3, 2, -1, 3, -2, 1][i]}deg)` }}
              />
            ))}
          </div>
        </section>
        <section className="space-y-5">
          <div className="rounded-[28px] bg-white/85 p-6 shadow-[var(--shadow-lift)] backdrop-blur-xl">
            <h2 className="font-display text-xl font-extrabold">选择一个身份，立即体验</h2>
            <p className="mt-1 text-sm text-ink-soft">演示账号无需密码 · 每个人都有独特的兴趣画像</p>
            <div className="mt-4 grid max-h-[430px] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
              {people.map((u) => (
                <form key={u.id} action={loginAs.bind(null, u.id)}>
                  <button
                    data-demo={`login-${u.handle}`}
                    className="group flex w-full items-center gap-3 rounded-2xl border border-transparent p-2.5 text-left transition-all hover:-translate-y-0.5 hover:border-pink/20 hover:bg-white hover:shadow-[var(--shadow-soft)]"
                  >
                    <UserAvatar src={u.avatar} name={u.name} size={44} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold group-hover:text-pink">{u.name}</span>
                      <span className="block truncate text-[11px] text-ink-faint">
                        {u.city} · {u.persona?.title}
                      </span>
                    </span>
                    <span className="hidden shrink-0 xl:block">
                      <InterestChip tag={u.interests[0]} size="sm" />
                    </span>
                  </button>
                </form>
              ))}
            </div>
          </div>
          <SignupCard />
        </section>
      </div>
    </div>
  );
}
