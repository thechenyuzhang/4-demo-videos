import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Bot, Users, FileText } from "lucide-react";
import { requireUser } from "@/lib/session";
import { getCircleBySlug, getCircleMessages, getCirclePosts } from "@/lib/queries";
import { presenceOf } from "@/lib/realtime";
import { CircleChat } from "@/components/circles/circle-chat";
import { JoinButton } from "@/components/circles/join-button";
import { Masonry } from "@/components/feed/masonry";
import { UserAvatar } from "@/components/common/user-avatar";
import { InterestChip } from "@/components/common/interest-chip";

export default async function CirclePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const user = await requireUser();
  const circle = getCircleBySlug(slug, user.id);
  if (!circle) notFound();
  const posts = getCirclePosts(circle.id, user.id);
  const messages = getCircleMessages(circle.id);
  return (
    <div className="pt-4 md:pt-6">
      <Link href="/circles" className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-ink-faint hover:text-ink">
        <ArrowLeft className="size-4" /> 全部兴趣圈
      </Link>
      <section className="relative overflow-hidden rounded-[30px] shadow-[var(--shadow-soft)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={circle.cover} alt="" className="h-[260px] w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/30 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-4 p-6 text-white">
          <div className="flex items-end gap-4">
            <span className="grid size-20 place-items-center rounded-[24px] bg-white text-4xl shadow-[var(--shadow-lift)]">{circle.emoji}</span>
            <div>
              <h1 className="font-display text-3xl font-black md:text-4xl" data-demo="circle-name">
                {circle.name}
              </h1>
              <p className="mt-1 max-w-xl text-sm text-white/80">{circle.description}</p>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-white/80">
                <span className="flex items-center gap-1">
                  <Users className="size-3.5" /> {circle.memberCount} 成员
                </span>
                <span className="flex items-center gap-1">
                  <FileText className="size-3.5" /> {circle.postCount} 篇笔记
                </span>
                {circle.tags.map((t) => (
                  <InterestChip key={t} tag={t} size="sm" />
                ))}
              </div>
            </div>
          </div>
          <JoinButton circleId={circle.id} slug={circle.slug} joined={circle.joined} />
        </div>
      </section>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 space-y-5">
          <div className="flex items-center gap-4 rounded-[24px] bg-white p-4 shadow-[var(--shadow-soft)]">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-candy text-2xl shadow-[var(--shadow-glow)]">{circle.hostEmoji}</span>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 font-display font-extrabold">
                {circle.hostName}
                <span className="flex shrink-0 items-center gap-0.5 rounded-full bg-violet/10 px-2 py-0.5 text-[10px] font-bold whitespace-nowrap text-violet">
                  <Bot className="size-3" /> AI 圈主
                </span>
              </p>
              <p className="line-clamp-2 text-xs text-ink-soft">{circle.hostPersona.replace(/^你是.*?，/, "")}</p>
            </div>
            <div className="hidden shrink-0 -space-x-2 sm:flex">
              {circle.allMembers.slice(0, 8).map((m) => (
                <Link key={m.id} href={`/u/${m.handle}`}>
                  <UserAvatar src={m.avatar} name={m.name} size={32} className="ring-2 ring-white" />
                </Link>
              ))}
            </div>
          </div>
          <h2 className="font-display text-lg font-extrabold">圈内笔记</h2>
          {posts.length ? <Masonry items={posts} /> : <p className="rounded-3xl bg-white p-10 text-center text-ink-faint">还没有笔记，来发第一篇吧</p>}
        </div>
        <div className="xl:sticky xl:top-6 xl:self-start">
          <CircleChat
            circleId={circle.id}
            hostName={circle.hostName}
            hostEmoji={circle.hostEmoji}
            initial={messages}
            joined={circle.joined}
            initialOnline={presenceOf(circle.id)}
          />
        </div>
      </div>
    </div>
  );
}
