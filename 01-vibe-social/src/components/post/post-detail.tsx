"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useCompletion, useObject } from "@ai-sdk/react";
import { Star, MessageCircle, Sparkles, Loader2, Send, Wand2, CornerDownRight, X, Eye, UserPlus, Check } from "lucide-react";
import { toast } from "sonner";
import type { CommentData, PostDetailData } from "@/lib/types";
import { addComment, recordView, toggleFollow, toggleSave } from "@/app/actions";
import { suggestionsSchema } from "@/lib/ai/schemas";
import { LikeButton } from "./like-button";
import { UserAvatar } from "@/components/common/user-avatar";
import { InterestChip } from "@/components/common/interest-chip";
import { useRealtime, useRealtimeContext } from "@/components/realtime/realtime-provider";
import { Button } from "@/components/ui/button";
import { cn, compactNumber, timeAgo } from "@/lib/utils";

export function PostDetail({ post }: { post: PostDetailData }) {
  const { me } = useRealtimeContext();
  const [comments, setComments] = useState<CommentData[]>(post.comments);
  const [stats, setStats] = useState({ likeCount: post.likeCount, saveCount: post.saveCount, commentCount: post.commentCount });
  const [saved, setSaved] = useState(post.saved);
  const [following, setFollowing] = useState(post.followingAuthor);
  const [replyTo, setReplyTo] = useState<CommentData | null>(null);
  const [draft, setDraft] = useState("");
  const [pending, start] = useTransition();
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    void recordView(post.id);
  }, [post.id]);

  useRealtime((e) => {
    if (e.type === "post-stats" && e.postId === post.id) setStats({ likeCount: e.likeCount, saveCount: e.saveCount, commentCount: e.commentCount });
  });

  const summary = useCompletion({
    api: "/api/ai/comment-summary",
    streamProtocol: "text",
    body: { postId: post.id },
    onError: () => toast.error("AI 总结失败，请确认本地 Ollama 已启动"),
  });

  const replies = useObject({
    api: "/api/ai/reply-suggestions",
    schema: suggestionsSchema,
    onError: () => toast.error("AI 回复建议生成失败"),
  });

  const save = () =>
    start(async () => {
      setSaved((s) => !s);
      const res = await toggleSave(post.id);
      if (!res.ok) {
        setSaved((s) => !s);
        return void toast.error(res.error);
      }
      setSaved(res.saved);
      setStats((s) => ({ ...s, saveCount: res.saveCount }));
      if (res.saved) toast.success("已收藏 ⭐", { description: "你的兴趣向量已更新，推荐会更懂你" });
    });

  const follow = () =>
    start(async () => {
      const res = await toggleFollow(post.author.id);
      if (res.ok) setFollowing(res.following);
    });

  const submit = () => {
    const text = draft.trim();
    if (!text) return;
    start(async () => {
      const res = await addComment(post.id, text, replyTo?.id ?? null);
      if (!res.ok) return void toast.error(res.error);
      if (replyTo) {
        setComments((list) =>
          list.map((c) => (c.id === replyTo.id || c.replies.some((r) => r.id === replyTo.id) ? { ...c, replies: [...c.replies, res.comment] } : c)),
        );
      } else setComments((list) => [res.comment, ...list]);
      setDraft("");
      setReplyTo(null);
      replies.clear();
      toast.success("评论已发布 💬");
    });
  };

  const askSuggestions = (target?: CommentData | null) => replies.submit({ postId: post.id, replyTo: (target ?? replyTo)?.id });

  const suggestionList = (replies.object?.suggestions ?? []).filter((s): s is string => !!s);

  return (
    <div className="pt-4 md:pt-6">
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 220, damping: 26 }}
        className="grid overflow-clip rounded-[28px] bg-white shadow-[var(--shadow-soft)] lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]"
      >
        <div className="relative bg-muted lg:sticky lg:top-0 lg:max-h-[calc(100dvh-48px)]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={post.cover} alt={post.title} className="size-full max-h-[78dvh] object-cover lg:max-h-none" style={{ aspectRatio: post.coverRatio }} data-demo="post-cover" />
          {post.aiAssisted && <span className="absolute top-4 left-4 rounded-full bg-candy px-3 py-1 text-xs font-bold text-white shadow-[var(--shadow-glow)]">✨ AI 共创笔记</span>}
        </div>

        <div className="flex min-w-0 flex-col">
          <div className="flex items-center gap-3 border-b border-border/70 px-6 py-4">
            <Link href={`/u/${post.author.handle}`} className="flex min-w-0 flex-1 items-center gap-3">
              <UserAvatar src={post.author.avatar} name={post.author.name} size={42} ring />
              <span className="min-w-0">
                <span className="block truncate font-bold">{post.author.name}</span>
                <span className="block text-xs text-ink-faint">{timeAgo(post.createdAt)}</span>
              </span>
            </Link>
            {post.author.id !== me.id && (
              <Button variant={following ? "soft" : "candy"} size="sm" onClick={follow} data-demo="follow-author">
                {following ? <Check /> : <UserPlus />} {following ? "已关注" : "关注"}
              </Button>
            )}
          </div>

          <div className="px-6 py-5">
            <h1 className="font-display text-2xl leading-snug font-extrabold text-balance" data-demo="post-title">
              {post.title}
            </h1>
            <div className="mt-3 space-y-2.5 text-[15px] leading-[1.85] text-ink/90">
              {post.body.split("\n").filter(Boolean).map((para, i) => (
                <p key={i}>{para}</p>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {post.tags.map((t) => (
                <InterestChip key={t} tag={t} size="sm" href={`/search?q=${encodeURIComponent(t)}`} />
              ))}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-faint">
              {post.circle && (
                <Link href={`/circles/${post.circle.slug}`} className="rounded-full bg-accent px-2.5 py-1 font-bold text-violet hover:bg-violet hover:text-white">
                  {post.circle.emoji} {post.circle.name}
                </Link>
              )}
              <span className="flex items-center gap-1">
                <Eye className="size-3.5" /> {compactNumber(post.viewCount)} 浏览
              </span>
            </div>
          </div>

          {/* AI comment summary */}
          <div className="mx-6 mb-4 overflow-hidden rounded-3xl bg-candy-soft p-4" data-demo="comment-summary" data-state={summary.isLoading ? "streaming" : summary.completion ? "done" : "idle"}>
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 font-display text-sm font-bold">
                <Sparkles className="size-4 text-pink" /> AI 评论区总结
              </p>
              <button
                onClick={() => summary.complete("")}
                disabled={summary.isLoading}
                data-demo="summarize-comments"
                className="flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-bold text-ink shadow-[var(--shadow-sticker)] hover:text-pink disabled:opacity-60"
              >
                {summary.isLoading ? <Loader2 className="size-3.5 animate-spin" /> : <Wand2 className="size-3.5" />}
                {summary.completion ? "重新总结" : `总结 ${stats.commentCount} 条评论`}
              </button>
            </div>
            <AnimatePresence>
              {summary.completion && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} className="mt-3 space-y-1.5 text-[13.5px] leading-relaxed text-ink">
                  {summary.completion.split("\n").filter((l) => l.trim()).map((l, i) => (
                    <p key={i}>{l}</p>
                  ))}
                  {summary.isLoading && <span className="inline-block h-4 w-0.5 animate-pulse bg-pink align-middle" />}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* comments */}
          <div className="flex-1 px-6 pb-4">
            <p className="mb-3 text-sm font-bold text-ink-soft">共 {stats.commentCount} 条评论</p>
            <ul className="space-y-4" data-demo="comment-list">
              <AnimatePresence initial={false}>
                {comments.map((c) => (
                  <CommentItem
                    key={c.id}
                    c={c}
                    authorId={post.author.id}
                    onReply={(t) => {
                      setReplyTo(t);
                      inputRef.current?.focus();
                    }}
                  />
                ))}
              </AnimatePresence>
              {comments.length === 0 && <li className="py-6 text-center text-sm text-ink-faint">还没有评论，来说两句吧 ✍️</li>}
            </ul>
          </div>

          {/* composer */}
          <div className="border-t border-border/70 bg-white/95 px-5 py-4 backdrop-blur-xl md:sticky md:bottom-0 md:px-6">
            <div className="mb-2 flex flex-wrap items-center gap-1.5" data-demo="reply-suggestions" data-state={replies.isLoading ? "streaming" : suggestionList.length ? "done" : "idle"}>
              <button
                onClick={() => askSuggestions()}
                disabled={replies.isLoading}
                data-demo="ai-reply"
                className="flex items-center gap-1 rounded-full bg-accent px-2.5 py-1 text-xs font-bold text-violet hover:bg-violet hover:text-white disabled:opacity-60"
              >
                {replies.isLoading ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />} AI 帮我回
              </button>
              {suggestionList.map((s, i) => (
                <motion.button
                  key={`${i}-${s.slice(0, 4)}`}
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  onClick={() => {
                    setDraft(s);
                    inputRef.current?.focus();
                  }}
                  data-demo={`reply-chip-${i}`}
                  className="max-w-full truncate rounded-full bg-white px-3 py-1 text-xs font-semibold text-ink shadow-[var(--shadow-sticker)] hover:text-pink"
                >
                  {s}
                </motion.button>
              ))}
            </div>
            {replyTo && (
              <div className="mb-2 flex items-center gap-1.5 text-xs text-ink-soft">
                <CornerDownRight className="size-3.5" /> 回复 <b>{replyTo.author.name}</b>：<span className="truncate">{replyTo.body}</span>
                <button onClick={() => setReplyTo(null)} className="ml-auto text-ink-faint hover:text-ink">
                  <X className="size-3.5" />
                </button>
              </div>
            )}
            <div className="flex items-end gap-2">
              <UserAvatar src={me.avatar} name={me.name} size={36} />
              <textarea
                ref={inputRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    submit();
                  }
                }}
                rows={1}
                placeholder={replyTo ? `回复 ${replyTo.author.name}…` : "说点什么，和作者同频一下～"}
                data-demo="comment-input"
                className="max-h-28 min-h-10 flex-1 resize-none rounded-2xl bg-muted px-4 py-2.5 text-sm outline-none focus:bg-white focus:ring-2 focus:ring-pink/40"
              />
              <Button variant="candy" size="icon-lg" className="size-10" onClick={submit} disabled={!draft.trim() || pending} data-demo="comment-submit" aria-label="发送评论">
                {pending ? <Loader2 className="animate-spin" /> : <Send />}
              </Button>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <LikeButton postId={post.id} liked={post.liked} count={stats.likeCount} size="lg" />
              <button
                onClick={save}
                data-demo="save-post"
                data-saved={saved}
                className={cn("inline-flex h-11 items-center gap-1 rounded-full bg-white px-4 text-sm font-semibold shadow-[var(--shadow-sticker)] transition-colors", saved ? "text-orange" : "text-ink-soft hover:text-orange")}
              >
                <motion.span key={String(saved)} initial={{ scale: 0.5, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 500, damping: 14 }}>
                  <Star className={cn("size-5", saved && "fill-orange")} strokeWidth={2.4} />
                </motion.span>
                {compactNumber(stats.saveCount)}
              </button>
              <span className="inline-flex h-11 items-center gap-1 rounded-full bg-white px-4 text-sm font-semibold text-ink-soft shadow-[var(--shadow-sticker)]">
                <MessageCircle className="size-5" strokeWidth={2.4} /> {stats.commentCount}
              </span>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

function CommentItem({ c, authorId, onReply }: { c: CommentData; authorId: string; onReply: (c: CommentData) => void }) {
  return (
    <motion.li layout initial={{ opacity: 0, y: -8, backgroundColor: "rgba(255,61,127,0.08)" }} animate={{ opacity: 1, y: 0, backgroundColor: "rgba(255,61,127,0)" }} transition={{ duration: 0.6 }} className="rounded-2xl">
      <div className="flex gap-3">
        <Link href={`/u/${c.author.handle}`}>
          <UserAvatar src={c.author.avatar} name={c.author.name} size={34} />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-ink-soft">
            {c.author.name}
            {c.author.id === authorId && <span className="ml-1.5 rounded-full bg-pink/10 px-1.5 py-px text-[10px] font-bold text-pink">作者</span>}
          </p>
          <p className="mt-0.5 text-sm leading-relaxed text-ink">{c.body}</p>
          <div className="mt-1 flex items-center gap-3 text-[11px] text-ink-faint">
            <span>{timeAgo(c.createdAt)}</span>
            <button onClick={() => onReply(c)} className="font-semibold hover:text-pink">
              回复
            </button>
          </div>
          {c.replies.length > 0 && (
            <ul className="mt-3 space-y-3 border-l-2 border-pink/15 pl-3">
              {c.replies.map((r) => (
                <li key={r.id} className="flex gap-2.5">
                  <UserAvatar src={r.author.avatar} name={r.author.name} size={26} />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-ink-soft">
                      {r.author.name}
                      {r.author.id === authorId && <span className="ml-1.5 rounded-full bg-pink/10 px-1.5 py-px text-[10px] font-bold text-pink">作者</span>}
                    </p>
                    <p className="mt-0.5 text-sm leading-relaxed">{r.body}</p>
                    <div className="mt-1 flex items-center gap-3 text-[11px] text-ink-faint">
                      <span>{timeAgo(r.createdAt)}</span>
                      <button onClick={() => onReply(r)} className="font-semibold hover:text-pink">
                        回复
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </motion.li>
  );
}
