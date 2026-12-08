import Link from "next/link";
import { notFound } from "next/navigation";
import { MapPin, Sparkles } from "lucide-react";
import { requireUser } from "@/lib/session";
import { getInterestRadar, getLikedPosts, getPostsByAuthor, getProfile, getSavedPosts } from "@/lib/queries";
import { UserAvatar } from "@/components/common/user-avatar";
import { InterestChip } from "@/components/common/interest-chip";
import { InterestRadar } from "@/components/profile/interest-radar";
import { ProfileActions } from "@/components/profile/profile-actions";
import { ProfileTabs } from "@/components/profile/profile-tabs";
import { compactNumber } from "@/lib/utils";

export default async function ProfilePage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  const me = await requireUser();
  const profile = getProfile(decodeURIComponent(handle), me.id);
  if (!profile) notFound();
  const { user, stats } = profile;
  const radar = getInterestRadar(user.id);
  const top = [...radar].sort((a, b) => b.value - a.value)[0];
  const tabs = [
    { key: "posts", label: "笔记", items: getPostsByAuthor(user.id, me.id), empty: profile.isMe ? "还没有发布笔记，去 AI 创作工坊写第一篇吧 ✍️" : "TA 还没有发布笔记" },
    { key: "saved", label: "收藏", items: getSavedPosts(user.id, me.id), empty: "还没有收藏" },
    { key: "liked", label: "赞过", items: getLikedPosts(user.id, me.id), empty: "还没有点赞" },
  ];
  return (
    <div className="pt-4 md:pt-6">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="relative overflow-hidden rounded-[30px] bg-white p-6 shadow-[var(--shadow-soft)] md:p-8">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-candy-animated opacity-90" />
          <div className="relative mt-10 flex flex-wrap items-end gap-5">
            <UserAvatar src={user.avatar} name={user.name} size={112} ring className="shadow-[var(--shadow-lift)]" />
            <div className="min-w-0 flex-1 pb-1">
              <h1 className="font-display text-3xl font-black" data-demo="profile-name">
                {user.name}
                {user.persona?.emoji && <span className="ml-2 text-2xl">{user.persona.emoji}</span>}
              </h1>
              <p className="mt-0.5 flex flex-wrap items-center gap-2 text-sm font-semibold text-violet">
                {user.persona?.title}
                {user.city && (
                  <span className="flex items-center gap-0.5 text-xs font-medium text-ink-faint">
                    <MapPin className="size-3" /> {user.city}
                  </span>
                )}
                <span className="text-xs font-medium text-ink-faint">@{user.handle}</span>
              </p>
            </div>
            {!profile.isMe && <ProfileActions userId={user.id} following={profile.isFollowing} followers={stats.followers} />}
          </div>
          <p className="relative mt-5 max-w-2xl text-[15px] leading-relaxed">{user.bio || "这个人很神秘，还没有写简介"}</p>
          <div className="relative mt-3 flex flex-wrap gap-1.5">
            {(user.persona?.keywords ?? []).map((k) => (
              <span key={k} className="rounded-full bg-candy-soft px-3 py-1 text-xs font-bold shadow-[var(--shadow-sticker)]">
                #{k}
              </span>
            ))}
          </div>
          <div className="relative mt-6 flex flex-wrap gap-3" data-demo="profile-stats">
            {[
              ["粉丝", stats.followers],
              ["关注", stats.following],
              ["获赞与收藏", stats.likesReceived],
              ["笔记", tabs[0].items.length],
            ].map(([k, v]) => (
              <div key={k as string} className="min-w-[96px] rounded-2xl bg-muted/70 px-4 py-2.5">
                <p className="font-display text-2xl font-black">{compactNumber(v as number)}</p>
                <p className="text-xs font-semibold text-ink-faint">{k}</p>
              </div>
            ))}
            {profile.matchPercent !== null && (
              <div className="min-w-[96px] rounded-2xl bg-candy px-4 py-2.5 text-white shadow-[var(--shadow-glow)]">
                <p className="font-display text-2xl font-black">{profile.matchPercent}%</p>
                <p className="text-xs font-semibold text-white/85">和你的同频指数</p>
              </div>
            )}
          </div>
          {profile.circles.length > 0 && (
            <div className="relative mt-5 flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-ink-faint">加入的圈子</span>
              {profile.circles.map((c) => (
                <Link key={c.id} href={`/circles/${c.slug}`} className="rounded-full bg-accent px-3 py-1 text-xs font-bold text-violet hover:bg-violet hover:text-white">
                  {c.emoji} {c.name}
                </Link>
              ))}
            </div>
          )}
        </section>
        <section className="flex flex-col items-center rounded-[30px] bg-white p-5 shadow-[var(--shadow-soft)]">
          <p className="flex items-center gap-1.5 self-start font-display font-extrabold">
            <Sparkles className="size-4 text-pink" /> 兴趣雷达
          </p>
          <InterestRadar data={radar} />
          <p className="text-center text-xs text-ink-soft">
            最强维度：<b className="text-pink">{top.label}</b> · 由兴趣标签与笔记 / 收藏 / 点赞行为计算
          </p>
          <div className="mt-3 flex flex-wrap justify-center gap-1.5">
            {user.interests.map((t) => (
              <InterestChip key={t} tag={t} size="sm" />
            ))}
          </div>
        </section>
      </div>
      <div className="mt-8">
        <ProfileTabs tabs={tabs} />
      </div>
    </div>
  );
}
