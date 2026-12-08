"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useObject } from "@ai-sdk/react";
import { Send, Sparkles, Loader2, ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import type { DMMessageData, UserLite } from "@/lib/types";
import { suggestionsSchema } from "@/lib/ai/schemas";
import { markConversationRead, sendDM, sendTyping } from "@/app/actions";
import { UserAvatar } from "@/components/common/user-avatar";
import { InterestChip } from "@/components/common/interest-chip";
import { useRealtime, useRealtimeContext } from "@/components/realtime/realtime-provider";
import { cn } from "@/lib/utils";

function clock(t: number) {
  const d = new Date(t);
  return `${d.getHours().toString().padStart(2, "0")}:${d.getMinutes().toString().padStart(2, "0")}`;
}

export function ChatThread({
  conversationId,
  other,
  initial,
  unread,
  draft: initialDraft,
}: {
  conversationId: string;
  other: UserLite & { bio: string; interests: string[] };
  initial: DMMessageData[];
  unread: number;
  draft?: string;
}) {
  const { me, setUnreadDM, activeConversationRef } = useRealtimeContext();
  const [messages, setMessages] = useState(initial);
  const [text, setText] = useState(initialDraft ?? "");
  const [typing, setTyping] = useState(false);
  const [, start] = useTransition();
  const listRef = useRef<HTMLDivElement>(null);
  const lastTyping = useRef(0);
  const typingTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const suggest = useObject({ api: "/api/ai/dm-suggestions", schema: suggestionsSchema, onError: () => toast.error("AI 回复建议生成失败") });
  const chips = (suggest.object?.suggestions ?? []).filter((s): s is string => !!s);

  useEffect(() => {
    activeConversationRef.current = conversationId;
    if (unread) setUnreadDM((n) => n - unread);
    void markConversationRead(conversationId);
    return () => {
      activeConversationRef.current = null;
    };
  }, [conversationId, unread, setUnreadDM, activeConversationRef]);

  // The icebreaker arrives as ?draft=… — consume it so a reload or a shared link doesn't re-fill the box.
  useEffect(() => {
    if (initialDraft) window.history.replaceState(null, "", `/messages/${conversationId}`);
  }, [initialDraft, conversationId]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages.length, typing, chips.length]);

  useRealtime((e) => {
    if (e.type === "dm" && e.conversationId === conversationId) {
      setMessages((list) => (list.some((m) => m.id === e.message.id) ? list : [...list, e.message]));
      if (e.message.senderId !== me.id) {
        setTyping(false);
        void markConversationRead(conversationId);
        suggest.submit({ conversationId });
      }
    }
    if (e.type === "typing" && e.conversationId === conversationId && e.userId !== me.id) {
      setTyping(true);
      clearTimeout(typingTimer.current);
      typingTimer.current = setTimeout(() => setTyping(false), 3500);
    }
  });

  const onChange = (v: string) => {
    setText(v);
    if (Date.now() - lastTyping.current > 1500) {
      lastTyping.current = Date.now();
      void sendTyping(conversationId);
    }
  };

  const send = () => {
    const body = text.trim();
    if (!body) return;
    setText("");
    suggest.clear();
    start(async () => {
      const res = await sendDM(conversationId, body);
      if (!res.ok) {
        setText(body);
        return void toast.error(res.error);
      }
      setMessages((list) => (list.some((m) => m.id === res.message.id) ? list : [...list, res.message]));
    });
  };


  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 border-b border-border/70 px-5 py-3.5">
        <Link href="/messages" className="md:hidden" aria-label="返回">
          <ArrowLeft className="size-5" />
        </Link>
        <Link href={`/u/${other.handle}`} className="flex min-w-0 flex-1 items-center gap-3">
          <UserAvatar src={other.avatar} name={other.name} size={40} ring />
          <div className="min-w-0">
            <p className="font-bold">{other.name}</p>
            <AnimatePresence mode="wait">
              {typing ? (
                <motion.p key="t" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-xs font-semibold text-pink" data-demo="typing-indicator">
                  正在输入…
                </motion.p>
              ) : (
                <motion.p key="b" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="truncate text-xs text-ink-faint">
                  {other.bio}
                </motion.p>
              )}
            </AnimatePresence>
          </div>
        </Link>
        <div className="hidden gap-1 lg:flex">
          {other.interests.slice(0, 3).map((t) => (
            <InterestChip key={t} tag={t} size="sm" active={me.interests.includes(t)} />
          ))}
        </div>
      </div>

      <div ref={listRef} className="min-h-0 flex-1 space-y-2 overflow-y-auto px-5 py-5 dotted-bg" data-demo="dm-messages">
        {messages.length === 0 && (
          <div className="mx-auto mt-10 max-w-xs text-center">
            <UserAvatar src={other.avatar} name={other.name} size={72} ring className="mx-auto" />
            <p className="mt-3 font-display font-bold">和 {other.name} 打个招呼吧</p>
            <p className="text-xs text-ink-faint">你们有 {other.interests.filter((i) => me.interests.includes(i)).length} 个共同兴趣</p>
          </div>
        )}
        <AnimatePresence initial={false}>
          {messages.map((m, i) => {
            const mine = m.senderId === me.id;
            const showTime = i === 0 || m.createdAt - messages[i - 1].createdAt > 10 * 60_000;
            return (
              <motion.div key={m.id} layout="position" initial={{ opacity: 0, y: 12, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: "spring", stiffness: 380, damping: 28 }}>
                {showTime && <p className="my-3 text-center text-[10px] font-semibold text-ink-faint">{clock(m.createdAt)}</p>}
                <div className={cn("flex items-end gap-2", mine && "flex-row-reverse")} data-demo={mine ? "dm-mine" : "dm-theirs"}>
                  {!mine && <UserAvatar src={other.avatar} name={other.name} size={28} />}
                  <p
                    className={cn(
                      "max-w-[70%] rounded-[20px] px-4 py-2.5 text-[14.5px] leading-relaxed whitespace-pre-wrap",
                      mine ? "rounded-br-md bg-candy text-white shadow-[var(--shadow-glow)]" : "rounded-bl-md bg-white text-ink shadow-[var(--shadow-sticker)]",
                    )}
                  >
                    {m.body}
                  </p>
                </div>
              </motion.div>
            );
          })}
          {typing && (
            <motion.div key="typing" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex items-end gap-2">
              <UserAvatar src={other.avatar} name={other.name} size={28} />
              <span className="flex gap-1 rounded-[20px] rounded-bl-md bg-white px-4 py-3 shadow-[var(--shadow-sticker)]">
                {[0, 1, 2].map((d) => (
                  <motion.span key={d} className="size-1.5 rounded-full bg-ink-faint" animate={{ y: [0, -4, 0] }} transition={{ repeat: Infinity, duration: 0.8, delay: d * 0.15 }} />
                ))}
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="border-t border-border/70 p-4">
        <div className="mb-2 flex flex-wrap items-center gap-1.5" data-demo="dm-suggestions" data-state={suggest.isLoading ? "streaming" : chips.length ? "done" : "idle"}>
          <button
            onClick={() => suggest.submit({ conversationId })}
            disabled={suggest.isLoading}
            data-demo="dm-ai-suggest"
            className="flex items-center gap-1 rounded-full bg-accent px-2.5 py-1 text-xs font-bold text-violet hover:bg-violet hover:text-white disabled:opacity-60"
          >
            {suggest.isLoading ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />} AI 帮我回
          </button>
          <AnimatePresence>
            {chips.map((s, i) => (
              <motion.button
                key={`${i}-${s.slice(0, 3)}`}
                initial={{ opacity: 0, scale: 0.85, y: 6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
                onClick={() => {
                  setText(s);
                  inputRef.current?.focus();
                }}
                data-demo={`dm-chip-${i}`}
                className="max-w-full truncate rounded-full bg-white px-3 py-1 text-xs font-semibold shadow-[var(--shadow-sticker)] hover:text-pink"
              >
                {s}
              </motion.button>
            ))}
          </AnimatePresence>
        </div>
        <div className="flex items-end gap-2">
          <textarea
            ref={inputRef}
            value={text}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send();
              }
            }}
            rows={text.length > 40 ? 3 : 1}
            placeholder={`发消息给 ${other.name}…`}
            data-demo="dm-input"
            className="max-h-32 min-h-11 flex-1 resize-none rounded-[22px] bg-muted px-4 py-3 text-sm leading-relaxed outline-none focus:bg-white focus:ring-2 focus:ring-pink/40"
          />
          <button onClick={send} disabled={!text.trim()} data-demo="dm-send" className="grid size-11 shrink-0 place-items-center rounded-full bg-candy text-white shadow-[var(--shadow-glow)] transition-transform active:scale-90 disabled:opacity-50" aria-label="发送">
            <Send className="size-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
