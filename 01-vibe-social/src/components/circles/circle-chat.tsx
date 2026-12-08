"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Send, Loader2, Radio, Bot } from "lucide-react";
import { toast } from "sonner";
import type { RealtimeEvent } from "@/lib/realtime";
import type { CircleMessageData } from "@/lib/types";
import { sendCircleMessage } from "@/app/actions";
import { UserAvatar } from "@/components/common/user-avatar";
import { useRealtimeContext } from "@/components/realtime/realtime-provider";
import { cn, timeAgo } from "@/lib/utils";

type BotStream = { id: string; text: string; phase: "start" | "delta" | "done" | "error" };

/** Live circle discussion over a room-scoped SSE stream; the AI host's answer streams token-by-token to everyone. */
export function CircleChat({
  circleId,
  hostName,
  hostEmoji,
  initial,
  joined,
  initialOnline,
}: {
  circleId: string;
  hostName: string;
  hostEmoji: string;
  initial: CircleMessageData[];
  joined: boolean;
  initialOnline: number;
}) {
  const { me } = useRealtimeContext();
  const [messages, setMessages] = useState(initial);
  const [bot, setBot] = useState<BotStream | null>(null);
  const [online, setOnline] = useState(Math.max(1, initialOnline));
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const es = new EventSource(`/api/stream?circle=${encodeURIComponent(circleId)}&scope=circle`);
    es.onmessage = (m) => {
      const e = JSON.parse(m.data) as RealtimeEvent | { type: "ready" | "ping" };
      if (e.type === "circle-presence") setOnline(Math.max(1, e.online));
      if (e.type === "circle-message") setMessages((list) => (list.some((x) => x.id === e.message.id) ? list : [...list, e.message]));
      if (e.type === "circle-bot") {
        if (e.phase === "done") {
          setBot(null);
          setMessages((list) => (list.some((x) => x.id === e.id) ? list : [...list, { id: e.id, body: e.text, createdAt: Date.now(), author: null }]));
        } else if (e.phase === "error") {
          setBot(null);
          toast.error(e.text);
        } else setBot({ id: e.id, text: e.text, phase: e.phase });
      }
    };
    return () => es.close();
  }, [circleId]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages.length, bot?.text]);

  const send = () => {
    const body = text.trim();
    if (!body) return;
    setText("");
    start(async () => {
      const res = await sendCircleMessage(circleId, body);
      if (!res.ok) {
        setText(body);
        toast.error(res.error);
      }
    });
  };

  return (
    <div className="flex h-[640px] flex-col overflow-hidden rounded-[28px] bg-white shadow-[var(--shadow-soft)]" data-demo="circle-chat">
      <div className="flex items-center justify-between border-b border-border/70 px-5 py-3.5">
        <div>
          <p className="font-display font-extrabold">实时讨论区</p>
          <p className="text-[11px] text-ink-faint">@圈主 或以问号结尾，AI 圈主会来回答</p>
        </div>
        <span className="flex items-center gap-1.5 rounded-full bg-mint/15 px-2.5 py-1 text-xs font-bold text-emerald-700" data-demo="circle-online">
          <Radio className="size-3.5 animate-pulse" /> {online} 人在线
        </span>
      </div>
      <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4 dotted-bg">
        <AnimatePresence initial={false}>
          {messages.map((m) => (
            <Bubble key={m.id} m={m} mine={m.author?.id === me.id} hostName={hostName} hostEmoji={hostEmoji} />
          ))}
          {bot && (
            <motion.div key="bot-stream" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} data-demo="circle-bot-streaming">
              <HostBubble hostName={hostName} hostEmoji={hostEmoji} text={bot.text} streaming />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div className="border-t border-border/70 p-3">
        {joined ? (
          <div className="flex items-center gap-2">
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && send()}
              placeholder={`说点什么… 试试「@圈主 新手怎么入门？」`}
              data-demo="circle-chat-input"
              className="h-11 flex-1 rounded-full bg-muted px-4 text-sm outline-none focus:bg-white focus:ring-2 focus:ring-pink/40"
            />
            <button onClick={send} disabled={!text.trim() || pending} data-demo="circle-chat-send" className="grid size-11 place-items-center rounded-full bg-candy text-white shadow-[var(--shadow-glow)] disabled:opacity-50" aria-label="发送">
              {pending ? <Loader2 className="size-5 animate-spin" /> : <Send className="size-5" />}
            </button>
          </div>
        ) : (
          <p className="py-2 text-center text-sm text-ink-faint">加入圈子后即可参与讨论 ✨</p>
        )}
      </div>
    </div>
  );
}

function Bubble({ m, mine, hostName, hostEmoji }: { m: CircleMessageData; mine: boolean; hostName: string; hostEmoji: string }) {
  if (!m.author) {
    return (
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} data-demo="circle-bot-message">
        <HostBubble hostName={hostName} hostEmoji={hostEmoji} text={m.body} time={m.createdAt} />
      </motion.div>
    );
  }
  return (
    <motion.div initial={{ opacity: 0, y: 10, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} className={cn("flex gap-2", mine && "flex-row-reverse")}>
      <UserAvatar src={m.author.avatar} name={m.author.name} size={32} />
      <div className={cn("max-w-[78%]", mine && "items-end text-right")}>
        <p className="mb-0.5 text-[11px] text-ink-faint">
          {m.author.name} · {timeAgo(m.createdAt)}
        </p>
        <p className={cn("inline-block rounded-2xl px-3.5 py-2 text-left text-sm leading-relaxed", mine ? "rounded-tr-md bg-ink text-white" : "rounded-tl-md bg-white shadow-[var(--shadow-sticker)]")}>{m.body}</p>
      </div>
    </motion.div>
  );
}

function HostBubble({ hostName, hostEmoji, text, time, streaming }: { hostName: string; hostEmoji: string; text: string; time?: number; streaming?: boolean }) {
  return (
    <div className="flex gap-2">
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-candy text-base shadow-[var(--shadow-glow)]">{hostEmoji}</span>
      <div className="max-w-[82%]">
        <p className="mb-0.5 flex items-center gap-1 text-[11px] text-ink-faint">
          <span className="font-bold text-violet">{hostName}</span>
          <span className="flex items-center gap-0.5 rounded-full bg-violet/10 px-1.5 text-[10px] font-bold text-violet">
            <Bot className="size-3" /> AI 圈主
          </span>
          {time && <span>· {timeAgo(time)}</span>}
        </p>
        <div className="ring-candy inline-block rounded-2xl rounded-tl-md bg-white px-3.5 py-2 text-sm leading-relaxed whitespace-pre-wrap shadow-[var(--shadow-sticker)]">
          {text || <span className="text-ink-faint">正在思考…</span>}
          {streaming && <span className="ml-0.5 inline-block h-4 w-0.5 animate-pulse bg-pink align-middle" />}
        </div>
      </div>
    </div>
  );
}
