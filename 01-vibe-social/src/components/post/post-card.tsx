"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { useState } from "react";
import type { PostCardData } from "@/lib/types";
import { UserAvatar } from "@/components/common/user-avatar";
import { LikeButton } from "./like-button";
import { WhyChip } from "./why-chip";
import { useRealtime } from "@/components/realtime/realtime-provider";

export const CARD_TEXT_HEIGHT = 92;

export function PostCard({ post, width, priority = false }: { post: PostCardData; width?: number; priority?: boolean }) {
  const [likeCount, setLikeCount] = useState(post.likeCount);
  const [liked, setLiked] = useState(post.liked);
  // live counters pushed over SSE when anyone likes this post
  useRealtime((e) => {
    if (e.type === "post-stats" && e.postId === post.id) setLikeCount(e.likeCount);
  });
  const imgH = width ? Math.round(width / post.coverRatio) : undefined;
  return (
    <motion.article
      whileHover={{ y: -5 }}
      transition={{ type: "spring", stiffness: 400, damping: 26 }}
      className="group overflow-hidden rounded-[24px] bg-white shadow-[var(--shadow-soft)] transition-shadow duration-300 hover:shadow-[var(--shadow-lift)]"
      data-demo={`post-card-${post.id}`}
      data-demo-card
    >
      <Link href={`/post/${post.id}`} className="block" data-demo="post-card-link">
        <div className="relative overflow-hidden bg-muted" style={imgH ? { height: imgH } : { aspectRatio: post.coverRatio }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={post.cover}
            alt={post.title}
            loading={priority ? "eager" : "lazy"}
            decoding="async"
            className="size-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.05]"
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/25 to-transparent" />
          {post.aiAssisted && (
            <span className="absolute top-2.5 left-2.5 rounded-full bg-candy px-2 py-0.5 text-[10px] font-bold text-white shadow-[var(--shadow-glow)]">✨ AI 共创</span>
          )}
          {post.why && <WhyChip why={post.why} className="absolute right-2.5 bottom-2.5 left-2.5 w-fit" />}
        </div>
      </Link>
      <div className="px-3.5 pt-2.5 pb-3" style={{ height: CARD_TEXT_HEIGHT }}>
        <Link href={`/post/${post.id}`}>
          <h3 className="line-clamp-2 min-h-[2.6em] text-[14px] leading-[1.3] font-bold text-ink">{post.title}</h3>
        </Link>
        <div className="mt-2 flex items-center justify-between gap-2">
          <Link href={`/u/${post.author.handle}`} className="flex min-w-0 items-center gap-1.5">
            <UserAvatar src={post.author.avatar} name={post.author.name} size={20} />
            <span className="truncate text-xs text-ink-soft hover:text-ink">{post.author.name}</span>
          </Link>
          <LikeButton
            postId={post.id}
            liked={liked}
            count={likeCount}
            onChange={(l, c) => {
              setLiked(l);
              setLikeCount(c);
            }}
          />
        </div>
      </div>
    </motion.article>
  );
}

export function PostCardSkeleton({ ratio }: { ratio: number }) {
  return (
    <div className="overflow-hidden rounded-[24px] bg-white shadow-[var(--shadow-soft)]">
      <div className="skeleton-shimmer" style={{ aspectRatio: ratio }} />
      <div className="space-y-2 p-3.5" style={{ height: CARD_TEXT_HEIGHT }}>
        <div className="skeleton-shimmer h-3.5 w-11/12 rounded-full" />
        <div className="skeleton-shimmer h-3.5 w-2/3 rounded-full" />
        <div className="flex items-center gap-2 pt-1.5">
          <div className="skeleton-shimmer size-5 rounded-full" />
          <div className="skeleton-shimmer h-3 w-16 rounded-full" />
        </div>
      </div>
    </div>
  );
}
