import { notFound } from "next/navigation";
import { requireUser } from "@/lib/session";
import { getConversation, getConversations } from "@/lib/queries";
import { ChatThread } from "@/components/messages/chat-thread";

export default async function ConversationPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ draft?: string }> }) {
  const [{ id }, { draft }] = await Promise.all([params, searchParams]);
  const user = await requireUser();
  const conv = getConversation(id, user.id);
  if (!conv) notFound();
  const unread = getConversations(user.id).find((c) => c.id === id)?.unread ?? 0;
  return <ChatThread key={id} conversationId={id} other={conv.other} initial={conv.messages} unread={unread} draft={draft} />;
}
