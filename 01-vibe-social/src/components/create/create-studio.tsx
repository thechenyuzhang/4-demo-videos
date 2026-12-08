"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useCompletion, useObject } from "@ai-sdk/react";
import { Wand2, Loader2, Sparkles, PenLine, ImagePlus, Check, X, Plus, Send, Hash, Lightbulb, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { COVER_STYLES, TONES, draftSchema, type CoverStyleKey, type ToneKey } from "@/lib/ai/schemas";
import { publishPost, suggestCircle } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/common/user-avatar";
import { useRealtimeContext } from "@/components/realtime/realtime-provider";
import { cleanTag, cn } from "@/lib/utils";

type Cover = { url: string; ratio: number } | { loading: true; ratio: number } | { error: string; ratio: number };
type CircleSuggestion = { id: string; name: string; emoji: string; slug: string; similarity: number };
type Ratio = "2:3" | "1:1" | "3:2";
const RATIOS: { key: Ratio; label: string; value: number }[] = [
  { key: "2:3", label: "竖图 2:3", value: 2 / 3 },
  { key: "1:1", label: "方图 1:1", value: 1 },
  { key: "3:2", label: "横图 3:2", value: 3 / 2 },
];

const IDEA_EXAMPLES = [
  "周六一个人去了安吉的云上草原，坐缆车上山，草甸上全是露营的人，傍晚的云海超级震撼，山顶风很大记得带外套",
  "第一次用手冲壶在家做咖啡，15g豆子 250ml水 92度，萃取2分半，酸甜平衡，比店里便宜太多了",
  "我家猫最近学会了开柜门偷猫条，装了儿童锁也没用，求各位猫奴支招",
];

export function CreateStudio() {
  const router = useRouter();
  const { me } = useRealtimeContext();
  const [idea, setIdea] = useState("");
  const [tone, setTone] = useState<ToneKey>("xhs");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [style, setStyle] = useState<CoverStyleKey>("film");
  const [ratio, setRatio] = useState<Ratio>("2:3");
  const [covers, setCovers] = useState<Cover[]>([]);
  const [chosen, setChosen] = useState<number | null>(null);
  const [subject, setSubject] = useState<string | null>(null);
  const [circleRecs, setCircleRecs] = useState<CircleSuggestion[] | null>(null);
  const [circleId, setCircleId] = useState<string | null>(null);
  const [aiUsed, setAiUsed] = useState(false);
  const [publishing, startPublish] = useTransition();
  const coverRun = useRef(0);

  const refreshCircles = async (t: string, b: string, h: string[]) => {
    try {
      const recs = await suggestCircle(`${t}\n${b}\n${h.join(" ")}`);
      setCircleRecs(recs);
      if (recs?.[0]) setCircleId(recs[0].id);
    } catch {
      /* non-critical */
    }
  };

  const compose = useObject({
    api: "/api/ai/compose",
    schema: draftSchema,
    onError: () => toast.error("AI 写作失败，请确认本地 Ollama 已启动"),
    onFinish: ({ object }) => {
      if (!object) return;
      setTitle(object.title);
      setBody(object.body);
      setTags([...new Set(object.hashtags.map(cleanTag).filter(Boolean))].slice(0, 6));
      setAiUsed(true);
      void refreshCircles(object.title, object.body, object.hashtags);
    },
  });

  const rewrite = useCompletion({
    api: "/api/ai/rewrite",
    streamProtocol: "text",
    onError: () => toast.error("AI 改写失败"),
  });
  const [rewriteMode, setRewriteMode] = useState<"polish" | "continue" | null>(null);
  const bodyBeforeRewrite = useRef("");

  const runRewrite = async (mode: "polish" | "continue") => {
    if (!body.trim()) return void toast("先写点正文，或者让 AI 先生成一篇 ✍️");
    bodyBeforeRewrite.current = body;
    setRewriteMode(mode);
    const out = await rewrite.complete(body, { body: { mode, title, tone } });
    if (out) {
      setBody(mode === "polish" ? out.trim() : `${bodyBeforeRewrite.current.trimEnd()}\n${out.trim()}`);
      setAiUsed(true);
      toast.success(mode === "polish" ? "润色完成 ✨" : "续写完成 ✍️");
    }
    setRewriteMode(null);
  };

  const streaming = compose.isLoading;
  const shownTitle = streaming ? (compose.object?.title ?? "") : title;
  const shownBody = streaming
    ? (compose.object?.body ?? "")
    : rewriteMode === "polish"
      ? rewrite.completion
      : rewriteMode === "continue"
        ? `${bodyBeforeRewrite.current.trimEnd()}\n${rewrite.completion}`
        : body;
  const shownTags = streaming ? (compose.object?.hashtags ?? []).filter((t): t is string => !!t).map(cleanTag) : tags;

  const generateCovers = async () => {
    if (!title.trim() && !body.trim()) return void toast("先生成或写下笔记内容，AI 才知道画什么 🎨");
    const run = ++coverRun.current;
    const r = RATIOS.find((x) => x.key === ratio)!;
    setCovers([0, 1, 2].map(() => ({ loading: true, ratio: r.value })));
    setChosen(null);
    let subj = subject;
    for (let i = 0; i < 3; i++) {
      try {
        const res = await fetch("/api/ai/cover", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ title, body, style, ratio, subject: subj ?? undefined, seed: Math.floor(Math.random() * 1e9) }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error);
        subj = json.subject;
        if (run !== coverRun.current) return;
        setSubject(json.subject);
        setCovers((cs) => cs.map((c, j) => (j === i ? { url: json.url, ratio: json.ratio } : c)));
        setChosen((c) => c ?? i);
      } catch (e) {
        if (run !== coverRun.current) return;
        setCovers((cs) => cs.map((c, j) => (j === i ? { error: (e as Error).message, ratio: r.value } : c)));
        if (i === 0) {
          toast.error((e as Error).message || "封面生成失败");
          setCovers((cs) => cs.map((c) => ("loading" in c ? { error: "已取消", ratio: r.value } : c)));
          return;
        }
      }
    }
  };

  const addTag = () => {
    const t = cleanTag(tagInput);
    if (t && !tags.includes(t) && tags.length < 8) setTags([...tags, t]);
    setTagInput("");
  };

  const chosenCover = chosen !== null ? covers[chosen] : null;
  const canPublish = !!title.trim() && !!body.trim() && !!chosenCover && "url" in chosenCover && !streaming && !rewriteMode;

  const publish = () =>
    startPublish(async () => {
      if (!chosenCover || !("url" in chosenCover)) return;
      const res = await publishPost({ title: title.trim(), body: body.trim(), tags, cover: chosenCover.url, coverRatio: chosenCover.ratio, circleId, aiAssisted: aiUsed });
      if (!res.ok) return void toast.error(res.error);
      toast.success("发布成功 🎉", { description: `已实时推送给 ${res.reached} 位兴趣相近的用户` });
      router.push(`/post/${res.id}`);
    });

  return (
    <div className="grid gap-6 pt-4 md:pt-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      {/* ── left: writing ─────────────────────────────────────────── */}
      <div className="space-y-5">
        <div>
          <p className="text-sm font-bold text-pink">AI 创作工坊 · Create Studio</p>
          <h1 className="font-display text-3xl font-black tracking-tight md:text-4xl">
            一句灵感，<span className="text-candy">一篇爆款</span>
          </h1>
        </div>

        <section className="rounded-[28px] bg-white p-5 shadow-[var(--shadow-soft)]">
          <label className="flex items-center gap-1.5 font-display font-bold">
            <Lightbulb className="size-4 text-orange" /> 你的灵感 / 随手记
          </label>
          <textarea
            value={idea}
            onChange={(e) => setIdea(e.target.value)}
            rows={4}
            maxLength={800}
            data-demo="idea-input"
            placeholder="随便写几句：去了哪、做了什么、有什么感受… AI 会帮你整理成一篇好笔记"
            className="mt-3 w-full resize-none rounded-2xl bg-muted/70 p-4 text-[15px] leading-relaxed outline-none focus:bg-white focus:ring-2 focus:ring-pink/40"
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {IDEA_EXAMPLES.map((ex, i) => (
              <button key={i} onClick={() => setIdea(ex)} className="max-w-[220px] truncate rounded-full bg-muted px-2.5 py-1 text-[11px] font-semibold text-ink-soft hover:text-pink">
                💡 {ex.slice(0, 14)}…
              </button>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {TONES.map((t) => (
              <button
                key={t.key}
                onClick={() => setTone(t.key)}
                data-demo={`tone-${t.key}`}
                className={cn("relative rounded-full px-3.5 py-1.5 text-sm font-bold transition-colors", tone === t.key ? "text-white" : "bg-muted text-ink-soft hover:text-ink")}
              >
                {tone === t.key && <motion.span layoutId="tone-pill" className="absolute inset-0 rounded-full bg-ink" transition={{ type: "spring", stiffness: 420, damping: 32 }} />}
                <span className="relative">
                  {t.emoji} {t.label}
                </span>
              </button>
            ))}
            <Button variant="candy" size="lg" className="ml-auto" onClick={() => compose.submit({ idea, tone })} disabled={idea.trim().length < 2 || streaming} data-demo="compose">
              {streaming ? <Loader2 className="animate-spin" /> : <Wand2 />} AI 生成笔记
            </Button>
          </div>
        </section>

        <section
          className={cn("relative rounded-[28px] bg-white p-5 shadow-[var(--shadow-soft)]", (streaming || rewriteMode) && "ring-candy")}
          data-demo="draft-editor"
          data-state={streaming ? "streaming" : rewriteMode ? "rewriting" : title ? "done" : "idle"}
        >
          <div className="mb-3 flex items-center justify-between">
            <p className="flex items-center gap-1.5 font-display font-bold">
              <PenLine className="size-4 text-violet" /> 笔记草稿
              {(streaming || rewriteMode) && (
                <span className="ml-1 flex items-center gap-1 rounded-full bg-candy px-2 py-0.5 text-[10px] font-bold text-white">
                  <Sparkles className="size-3" /> {streaming ? "AI 写作中" : rewriteMode === "polish" ? "AI 润色中" : "AI 续写中"}
                </span>
              )}
            </p>
            <div className="flex gap-1.5">
              <button onClick={() => runRewrite("polish")} disabled={!!rewriteMode || streaming} data-demo="polish" className="flex items-center gap-1 rounded-full bg-accent px-3 py-1.5 text-xs font-bold text-violet hover:bg-violet hover:text-white disabled:opacity-50">
                {rewriteMode === "polish" ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />} AI 润色
              </button>
              <button onClick={() => runRewrite("continue")} disabled={!!rewriteMode || streaming} data-demo="continue" className="flex items-center gap-1 rounded-full bg-accent px-3 py-1.5 text-xs font-bold text-violet hover:bg-violet hover:text-white disabled:opacity-50">
                {rewriteMode === "continue" ? <Loader2 className="size-3.5 animate-spin" /> : <PenLine className="size-3.5" />} 续写
              </button>
            </div>
          </div>
          <input
            value={shownTitle}
            onChange={(e) => setTitle(e.target.value)}
            readOnly={streaming}
            maxLength={40}
            placeholder="标题"
            data-demo="draft-title"
            className="w-full bg-transparent font-display text-xl font-extrabold outline-none placeholder:text-ink-faint/60"
          />
          <textarea
            value={shownBody}
            onChange={(e) => setBody(e.target.value)}
            readOnly={streaming || !!rewriteMode}
            rows={9}
            placeholder="正文…"
            data-demo="draft-body"
            className="mt-2 w-full resize-none bg-transparent text-[15px] leading-[1.85] outline-none placeholder:text-ink-faint/60"
          />
          <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-dashed pt-3" data-demo="draft-tags">
            <Hash className="size-4 text-ink-faint" />
            <AnimatePresence>
              {shownTags.map((t) => (
                <motion.span key={t} initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} className="flex items-center gap-1 rounded-full bg-candy-soft px-2.5 py-1 text-xs font-bold">
                  #{t}
                  {!streaming && (
                    <button onClick={() => setTags(tags.filter((x) => x !== t))} className="text-ink-faint hover:text-pink" aria-label="删除标签">
                      <X className="size-3" />
                    </button>
                  )}
                </motion.span>
              ))}
            </AnimatePresence>
            <span className="flex items-center gap-1 rounded-full bg-muted px-2 py-0.5">
              <input
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && addTag()}
                placeholder="添加标签"
                className="w-16 bg-transparent text-xs outline-none"
              />
              <button onClick={addTag} aria-label="添加标签">
                <Plus className="size-3.5 text-ink-faint" />
              </button>
            </span>
          </div>
        </section>
      </div>

      {/* ── right: cover + publish ───────────────────────────────── */}
      <div className="space-y-5">
        <section className="rounded-[28px] bg-white p-5 shadow-[var(--shadow-soft)]">
          <p className="flex items-center gap-1.5 font-display font-bold">
            <ImagePlus className="size-4 text-pink" /> AI 封面生成
            <span className="text-xs font-semibold text-ink-faint">· 本地 SDXL-Turbo</span>
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {COVER_STYLES.map((s) => (
              <button
                key={s.key}
                onClick={() => setStyle(s.key)}
                data-demo={`style-${s.key}`}
                className={cn("rounded-full px-3 py-1.5 text-xs font-bold transition-all", style === s.key ? "bg-candy text-white shadow-[var(--shadow-glow)]" : "bg-muted text-ink-soft hover:text-ink")}
              >
                {s.emoji} {s.label}
              </button>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-1.5">
            {RATIOS.map((r) => (
              <button key={r.key} onClick={() => setRatio(r.key)} className={cn("rounded-full px-2.5 py-1 text-[11px] font-bold", ratio === r.key ? "bg-ink text-white" : "bg-muted text-ink-soft")}>
                {r.label}
              </button>
            ))}
            <Button variant="violet" size="sm" className="ml-auto" onClick={generateCovers} disabled={covers.some((c) => "loading" in c)} data-demo="gen-covers">
              {covers.some((c) => "loading" in c) ? <Loader2 className="animate-spin" /> : covers.length ? <RotateCcw /> : <Sparkles />}
              {covers.length ? "再来一组" : "生成 3 张封面"}
            </Button>
          </div>
          {subject && <p className="mt-2 line-clamp-2 text-[11px] text-ink-faint">Prompt（AI 翻译）：{subject}</p>}
          <div className="mt-3 grid grid-cols-3 gap-2.5" data-demo="cover-grid" data-state={covers.length && covers.every((c) => !("loading" in c)) ? "done" : covers.length ? "loading" : "idle"}>
            {covers.length === 0 &&
              [0, 1, 2].map((i) => (
                <div key={i} className="grid place-items-center rounded-2xl border-2 border-dashed border-ink/10 text-2xl text-ink-faint/50" style={{ aspectRatio: RATIOS.find((r) => r.key === ratio)!.value }}>
                  🎨
                </div>
              ))}
            {covers.map((c, i) => (
              <motion.button
                key={i}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                onClick={() => "url" in c && setChosen(i)}
                data-demo={`cover-option-${i}`}
                data-state={"url" in c ? "done" : "loading" in c ? "loading" : "error"}
                className={cn("relative overflow-hidden rounded-2xl bg-muted transition-all", chosen === i && "ring-4 ring-pink ring-offset-2")}
                style={{ aspectRatio: c.ratio }}
              >
                {"url" in c ? (
                  <motion.img initial={{ opacity: 0, filter: "blur(12px)" }} animate={{ opacity: 1, filter: "blur(0px)" }} src={c.url} alt="" className="size-full object-cover" />
                ) : "loading" in c ? (
                  <div className="skeleton-shimmer grid size-full place-items-center">
                    <Loader2 className="size-5 animate-spin text-pink" />
                  </div>
                ) : (
                  <div className="grid size-full place-items-center p-2 text-center text-[10px] text-ink-faint">{c.error}</div>
                )}
                {chosen === i && (
                  <span className="absolute top-1.5 right-1.5 grid size-6 place-items-center rounded-full bg-pink text-white">
                    <Check className="size-3.5" strokeWidth={3} />
                  </span>
                )}
              </motion.button>
            ))}
          </div>
        </section>

        <section className="rounded-[28px] bg-white p-5 shadow-[var(--shadow-soft)]">
          <p className="font-display font-bold">🎯 发布到兴趣圈</p>
          <p className="mt-0.5 text-xs text-ink-faint">根据笔记语义自动推荐最契合的圈子</p>
          <div className="mt-3 flex flex-wrap gap-2" data-demo="circle-suggestions">
            {!circleRecs && <span className="text-xs text-ink-faint">生成或写完笔记后自动推荐</span>}
            {circleRecs?.map((c, i) => (
              <button
                key={c.id}
                onClick={() => setCircleId(circleId === c.id ? null : c.id)}
                className={cn("flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition-all", circleId === c.id ? "bg-violet text-white" : "bg-muted text-ink-soft")}
              >
                {c.emoji} {c.name}
                <span className="opacity-70">{c.similarity.toFixed(2)}</span>
                {i === 0 && <span className="rounded-full bg-white/25 px-1.5 text-[10px]">最匹配</span>}
              </button>
            ))}
            {body && !streaming && (
              <button onClick={() => refreshCircles(title, body, tags)} className="rounded-full px-2 text-xs font-semibold text-ink-faint hover:text-pink">
                重新推荐
              </button>
            )}
          </div>
        </section>

        <section className="rounded-[28px] bg-candy-soft p-5 shadow-[var(--shadow-soft)]">
          <p className="mb-3 font-display font-bold">👀 信息流预览</p>
          <div className="flex gap-4">
            <div className="w-[180px] shrink-0 overflow-hidden rounded-[20px] bg-white shadow-[var(--shadow-soft)]">
              {chosenCover && "url" in chosenCover ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={chosenCover.url} alt="" className="w-full object-cover" style={{ aspectRatio: chosenCover.ratio }} />
              ) : (
                <div className="grid aspect-[2/3] place-items-center bg-muted text-3xl">🖼️</div>
              )}
              <div className="p-2.5">
                <p className="line-clamp-2 text-[13px] leading-snug font-bold">{shownTitle || "你的标题会出现在这里"}</p>
                <p className="mt-1.5 flex items-center gap-1 text-[11px] text-ink-soft">
                  <UserAvatar src={me.avatar} name={me.name} size={16} /> {me.name}
                </p>
              </div>
            </div>
            <div className="flex flex-1 flex-col justify-between text-sm text-ink-soft">
              <ul className="space-y-1.5 text-xs">
                <li className="flex items-center gap-1.5">{title ? "✅" : "⬜️"} 标题与正文</li>
                <li className="flex items-center gap-1.5">{chosenCover && "url" in chosenCover ? "✅" : "⬜️"} 选择封面</li>
                <li className="flex items-center gap-1.5">{tags.length ? "✅" : "⬜️"} 话题标签</li>
                <li className="flex items-center gap-1.5">{circleId ? "✅" : "⬜️"} 发布圈子（可选）</li>
              </ul>
              <Button variant="candy" size="xl" className="mt-4 w-full" disabled={!canPublish || publishing} onClick={publish} data-demo="publish">
                {publishing ? <Loader2 className="animate-spin" /> : <Send />} 发布笔记
              </Button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
