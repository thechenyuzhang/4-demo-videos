import { notFound } from "next/navigation";
import { Sparkles } from "lucide-react";
import { requireUser } from "@/lib/session";
import { getPostCards, getPostDetail } from "@/lib/queries";
import { similarPosts } from "@/lib/recommender";
import { PostDetail } from "@/components/post/post-detail";
import { Masonry } from "@/components/feed/masonry";

export default async function PostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const post = getPostDetail(id, user.id);
  if (!post) notFound();
  const similar = similarPosts(id, 8);
  const cards = getPostCards(
    similar.map((s) => s.id),
    user.id,
    new Map(similar.map((s) => [s.id, { kind: "similar" as const, label: `内容相似度 ${s.similarity.toFixed(2)}`, similarity: s.similarity }])),
  );
  return (
    <div className="mx-auto max-w-[1180px]">
      <PostDetail key={post.id} post={post} />
      <section className="mt-10">
        <h2 className="mb-4 flex items-center gap-2 font-display text-xl font-extrabold">
          <Sparkles className="size-5 text-pink" /> 相似笔记 <span className="text-sm font-semibold text-ink-faint">· 基于向量近邻检索</span>
        </h2>
        <Masonry items={cards} />
      </section>
    </div>
  );
}
