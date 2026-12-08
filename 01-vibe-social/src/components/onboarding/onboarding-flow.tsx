"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useObject } from "@ai-sdk/react";
import { Check, Loader2, RefreshCw, Sparkles, Wand2, ArrowRight, UserPlus, ImagePlus } from "lucide-react";
import { toast } from "sonner";
import { INTERESTS } from "@/lib/interests";
import { personaSchema, type Persona } from "@/lib/ai/schemas";
import { completeOnboarding, previewRecommendations } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/common/user-avatar";
import { cn } from "@/lib/utils";

type Recs = Awaited<ReturnType<typeof previewRecommendations>>;


export function OnboardingFlow({ me }: { me: { name: string; avatar: string } }) {
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>([]);
  const [recs, setRecs] = useState<Recs | null>(null);
  const [joinCircles, setJoinCircles] = useState<string[]>([]);
  const [followUsers, setFollowUsers] = useState<string[]>([]);
  const [useNickname, setUseNickname] = useState(false);
  const [avatar, setAvatar] = useState(me.avatar);
  const [avatarLoading, setAvatarLoading] = useState(false);
  const [finishing, startFinish] = useTransition();
  const [loadingRecs, setLoadingRecs] = useState(false);

  const { object, submit, isLoading, error } = useObject({
    api: "/api/ai/persona",
    schema: personaSchema,
    onError: () => toast.error("AI 暂时没有响应，请确认本地 Ollama 已启动"),
    onFinish: async ({ object }) => {
      if (!object) return;
      setLoadingRecs(true);
      try {
        const r = await previewRecommendations(selected, object.bio);
        setRecs(r);
        setJoinCircles(r.circles.slice(0, 2).map((c) => c.id));
        setFollowUsers(r.people.slice(0, 3).map((p) => p.id));
      } catch {
        toast.error("推荐加载失败");
      } finally {
        setLoadingRecs(false);
      }
    },
  });

  const toggle = (name: string) => setSelected((s) => (s.includes(name) ? s.filter((x) => x !== name) : s.length >= 10 ? s : [...s, name]));
  const generate = () => {
    setRecs(null);
    submit({ interests: selected, name: me.name });
  };
  const done = !!object && !isLoading && !error;
  const persona = object as Partial<Persona> | undefined;

  const genAvatar = async () => {
    setAvatarLoading(true);
    try {
      const res = await fetch("/api/ai/avatar", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ seed: Math.floor(Math.random() * 1e9), interests: selected }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setAvatar(json.url);
      toast.success("专属 AI 头像已生成 🎨");
    } catch (e) {
      toast.error((e as Error).message || "头像生成失败");
    } finally {
      setAvatarLoading(false);
    }
  };

  const finish = () =>
    startFinish(async () => {
      const p = personaSchema.safeParse(object);
      if (!p.success) return void toast.error("兴趣 DNA 还没生成完整");
      const res = await completeOnboarding({ interests: selected, persona: p.data, useNickname, joinCircles, followUsers });
      if (!res.ok) return void toast.error(res.error);
      toast.success("欢迎来到同频 Vibe 🎉", { description: "已根据你的兴趣 DNA 生成专属推荐" });
      router.push("/");
      router.refresh();
    });

  return (
    <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr]">
      {/* step 1 — interests */}
      <section>
        <p className="text-sm font-bold text-pink">STEP 1 · 兴趣冷启动</p>
        <h1 className="mt-1 font-display text-4xl leading-tight font-black tracking-tight">
          你对什么<span className="text-candy">上头</span>？
        </h1>
        <p className="mt-2 text-ink-soft">选 3-10 个兴趣，AI 会读出你的「兴趣 DNA」，并为你推荐同频的圈子和人。</p>
        <div className="mt-6 flex flex-wrap gap-2.5" data-demo="interest-cloud">
          {INTERESTS.map((i, n) => {
            const on = selected.includes(i.name);
            return (
              <motion.button
                key={i.name}
                data-demo={`interest-${i.name}`}
                initial={{ opacity: 0, scale: 0.6, y: 20 }}
                animate={{ opacity: 1, scale: on ? 1.06 : 1, y: 0, rotate: on ? (n % 2 ? 2 : -2) : 0 }}
                whileHover={{ y: -3 }}
                whileTap={{ scale: 0.9 }}
                transition={{ type: "spring", stiffness: 500, damping: 22, delay: n * 0.015 }}
                onClick={() => toggle(i.name)}
                className={cn(
                  "relative flex items-center gap-1.5 rounded-full px-4 py-2 text-[15px] font-bold transition-colors",
                  on ? "bg-candy text-white shadow-[var(--shadow-glow)]" : "bg-white text-ink shadow-[var(--shadow-sticker)] hover:text-pink",
                )}
              >
                <span className="text-lg">{i.emoji}</span>
                {i.name}
                {on && (
                  <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="-mr-1 grid size-4 place-items-center rounded-full bg-white/25">
                    <Check className="size-3" strokeWidth={3.5} />
                  </motion.span>
                )}
              </motion.button>
            );
          })}
        </div>
        <div className="mt-8 flex items-center gap-4">
          <Button variant="candy" size="xl" disabled={selected.length < 3 || isLoading} onClick={generate} data-demo="generate-dna">
            {isLoading ? <Loader2 className="animate-spin" /> : <Wand2 />}
            {object ? "重新生成兴趣 DNA" : "生成我的兴趣 DNA"}
          </Button>
          <span className="text-sm font-semibold text-ink-faint">
            已选 <span className="font-display text-lg text-pink">{selected.length}</span> / 10
          </span>
        </div>
      </section>

      {/* step 2 — streamed persona card + recommendations */}
      <section className="space-y-5">
        <AnimatePresence mode="wait">
          {!object && !isLoading ? (
            <motion.div key="placeholder" exit={{ opacity: 0, scale: 0.95 }} className="grid h-[300px] place-items-center rounded-[28px] border-2 border-dashed border-ink/10 bg-white/40 text-center">
              <div>
                <div className="text-5xl">🧬</div>
                <p className="mt-3 font-display text-lg font-bold">你的兴趣 DNA 将在这里生成</p>
                <p className="text-sm text-ink-faint">AI SDK 流式结构化输出 · qwen3 本地模型</p>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="card"
              initial={{ opacity: 0, y: 30, rotate: -2 }}
              animate={{ opacity: 1, y: 0, rotate: 0 }}
              transition={{ type: "spring", stiffness: 200, damping: 20 }}
              data-demo="persona-card"
              data-state={done ? "done" : "streaming"}
              className="ring-candy relative overflow-hidden rounded-[28px] bg-white p-6 shadow-[var(--shadow-lift)]"
            >
              <div className="pointer-events-none absolute -top-16 -right-16 size-48 rounded-full bg-pink/15 blur-2xl" />
              <div className="pointer-events-none absolute -bottom-20 -left-10 size-48 rounded-full bg-violet/15 blur-2xl" />
              <div className="relative flex items-start gap-4">
                <div className="relative">
                  <UserAvatar src={avatar} name={me.name} size={76} ring />
                  <span className="absolute -right-1 -bottom-1 text-2xl">{persona?.emoji?.slice(0, 2)}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold tracking-widest text-pink uppercase">兴趣 DNA · Vibe Card</p>
                  <h2 className="mt-1 font-display text-2xl font-black">{persona?.nickname || <Shimmer w="40%" />}</h2>
                  <p className="mt-0.5 font-semibold text-violet">{persona?.title || <Shimmer w="60%" />}</p>
                </div>
              </div>
              <p className="relative mt-4 min-h-[48px] text-[15px] leading-relaxed text-ink">
                {persona?.bio ? (
                  <>
                    “{persona.bio}
                    {isLoading && !persona.keywords?.length && <span className="ml-0.5 inline-block h-4 w-0.5 animate-pulse bg-pink align-middle" />}”
                  </>
                ) : (
                  <Shimmer w="90%" />
                )}
              </p>
              <div className="relative mt-4 flex flex-wrap gap-2">
                {(persona?.keywords ?? []).filter(Boolean).map((k, i) => (
                  <motion.span
                    key={`${k}-${i}`}
                    initial={{ scale: 0, rotate: -10 }}
                    animate={{ scale: 1, rotate: [-3, 2, -2][i % 3] }}
                    className="rounded-full bg-candy-soft px-3 py-1 text-sm font-bold text-ink shadow-[var(--shadow-sticker)]"
                  >
                    #{k}
                  </motion.span>
                ))}
                {selected.map((s) => (
                  <span key={s} className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-ink-soft">
                    {INTERESTS.find((x) => x.name === s)?.emoji} {s}
                  </span>
                ))}
              </div>
              {done && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="relative mt-5 flex flex-wrap items-center gap-2 border-t border-dashed pt-4">
                  <button
                    onClick={() => setUseNickname((v) => !v)}
                    data-demo="use-nickname"
                    className={cn("flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition-colors", useNickname ? "bg-ink text-white" : "bg-muted text-ink-soft hover:text-ink")}
                  >
                    {useNickname ? <Check className="size-3.5" /> : <Sparkles className="size-3.5" />} 用「{persona?.nickname}」作昵称
                  </button>
                  <button onClick={genAvatar} disabled={avatarLoading} data-demo="gen-avatar" className="flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs font-bold text-ink-soft hover:text-ink disabled:opacity-60">
                    {avatarLoading ? <Loader2 className="size-3.5 animate-spin" /> : <ImagePlus className="size-3.5" />} AI 生成专属头像
                  </button>
                  <button onClick={generate} className="flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs font-bold text-ink-soft hover:text-ink">
                    <RefreshCw className="size-3.5" /> 换一张
                  </button>
                </motion.div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {(loadingRecs || recs) && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-4" data-demo="onboarding-recs">
            <div className="rounded-[28px] bg-white p-5 shadow-[var(--shadow-soft)]">
              <p className="mb-3 font-display font-bold">🎯 为你推荐的兴趣圈</p>
              {loadingRecs ? (
                <div className="grid grid-cols-2 gap-2">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton-shimmer h-16 rounded-2xl" />)}</div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {recs!.circles.map((c, i) => {
                    const on = joinCircles.includes(c.id);
                    return (
                      <motion.button
                        key={c.id}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.06 }}
                        onClick={() => setJoinCircles((s) => (on ? s.filter((x) => x !== c.id) : [...s, c.id]))}
                        data-demo={`rec-circle-${c.slug}`}
                        className={cn("flex items-center gap-2.5 rounded-2xl p-2 text-left transition-all", on ? "bg-accent ring-2 ring-violet/50" : "bg-muted/60 hover:bg-muted")}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={c.cover} alt="" className="size-11 rounded-xl object-cover" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-bold">
                            {c.emoji} {c.name}
                          </span>
                          <span className="block truncate text-[11px] text-ink-faint">
                            {c.reason} · {c.similarity.toFixed(2)}
                          </span>
                        </span>
                        <span className={cn("grid size-5 shrink-0 place-items-center rounded-full", on ? "bg-violet text-white" : "bg-white text-ink-faint")}>
                          <Check className="size-3" strokeWidth={3} />
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
              )}
            </div>
            <div className="rounded-[28px] bg-white p-5 shadow-[var(--shadow-soft)]">
              <p className="mb-3 font-display font-bold">💞 和你同频的人</p>
              {loadingRecs ? (
                <div className="flex gap-3">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton-shimmer h-24 w-24 rounded-2xl" />)}</div>
              ) : (
                <div className="flex gap-3 overflow-x-auto pb-1 scrollbar-none">
                  {recs!.people.map((p, i) => {
                    const on = followUsers.includes(p.id);
                    return (
                      <motion.button
                        key={p.id}
                        initial={{ opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: i * 0.06, type: "spring" }}
                        onClick={() => setFollowUsers((s) => (on ? s.filter((x) => x !== p.id) : [...s, p.id]))}
                        data-demo={`rec-user-${p.handle}`}
                        className={cn("flex w-[108px] shrink-0 flex-col items-center rounded-2xl p-3 text-center transition-all", on ? "bg-candy-soft ring-2 ring-pink/40" : "bg-muted/60")}
                      >
                        <UserAvatar src={p.avatar} name={p.name} size={48} />
                        <span className="mt-1.5 w-full truncate text-xs font-bold">{p.name}</span>
                        <span className="font-display text-sm font-extrabold text-pink">{p.percent}%</span>
                        <span className={cn("mt-1 flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-bold", on ? "bg-pink text-white" : "bg-white text-ink-soft")}>
                          {on ? <Check className="size-3" /> : <UserPlus className="size-3" />} {on ? "已关注" : "关注"}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
              )}
            </div>
            <Button variant="candy" size="xl" className="w-full" disabled={!done || finishing || loadingRecs} onClick={finish} data-demo="finish-onboarding">
              {finishing ? <Loader2 className="animate-spin" /> : <ArrowRight />}
              进入同频 Vibe（加入 {joinCircles.length} 个圈 · 关注 {followUsers.length} 人）
            </Button>
          </motion.div>
        )}
      </section>
    </div>
  );
}

function Shimmer({ w }: { w: string }) {
  return <span className="skeleton-shimmer inline-block h-[0.9em] rounded-full align-middle" style={{ width: w }} />;
}
