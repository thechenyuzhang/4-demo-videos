import Link from "next/link";
import type { CircleCardData } from "@/lib/types";
import { UserAvatar } from "@/components/common/user-avatar";
import { JoinButton } from "./join-button";

export function CircleCard({ c }: { c: CircleCardData }) {
  return (
    <Link
      href={`/circles/${c.slug}`}
      data-demo={`circle-card-${c.slug}`}
      className="group relative block overflow-hidden rounded-[26px] bg-white shadow-[var(--shadow-soft)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[var(--shadow-lift)]"
    >
      <div className="relative h-36 overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={c.cover} alt="" className="size-full object-cover transition-transform duration-700 group-hover:scale-105" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-black/5 to-transparent" />
        <span className="absolute top-3 left-3 grid size-12 place-items-center rounded-2xl bg-white text-2xl shadow-[var(--shadow-sticker)] transition-transform group-hover:-rotate-6">{c.emoji}</span>
        {typeof c.similarity === "number" && (
          <span className="absolute top-3 right-3 rounded-full bg-white/85 px-2 py-0.5 text-[11px] font-extrabold text-pink backdrop-blur">契合 {Math.round(c.similarity * 100)}%</span>
        )}
        <h3 className="absolute bottom-3 left-4 font-display text-xl font-extrabold text-white drop-shadow">{c.name}</h3>
      </div>
      <div className="p-4">
        <p className="line-clamp-2 min-h-[2.8em] text-sm leading-relaxed text-ink-soft">{c.description}</p>
        <div className="mt-3 flex items-center justify-between">
          <div className="flex items-center">
            <div className="flex -space-x-2">
              {c.members.slice(0, 4).map((m) => (
                <UserAvatar key={m.id} src={m.avatar} name={m.name} size={26} className="ring-2 ring-white" />
              ))}
            </div>
            <span className="ml-2 text-xs text-ink-faint">
              {c.memberCount} 成员 · {c.postCount} 笔记
            </span>
          </div>
          <JoinButton circleId={c.id} slug={c.slug} joined={c.joined} size="sm" />
        </div>
        <p className="mt-3 flex items-center gap-1.5 rounded-xl bg-accent/70 px-2.5 py-1.5 text-[11px] font-semibold text-violet">
          <span>{c.hostEmoji}</span> AI 圈主「{c.hostName}」在线答疑
        </p>
      </div>
    </Link>
  );
}
