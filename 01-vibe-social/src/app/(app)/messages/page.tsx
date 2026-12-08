import Link from "next/link";
import { requireUser } from "@/lib/session";
import { getConversations } from "@/lib/queries";
import { ConversationList } from "@/components/messages/conversation-list";

export const metadata = { title: "私信" };

export default async function MessagesPage() {
  const user = await requireUser();
  return (
    <>
      <div className="h-full md:hidden">
        <ConversationList initial={getConversations(user.id)} />
      </div>
      <div className="hidden h-full place-items-center bg-candy-soft/40 md:grid">
        <div className="text-center">
          <div className="text-6xl">💌</div>
          <p className="mt-3 font-display text-xl font-extrabold">选择一个对话</p>
          <p className="mt-1 text-sm text-ink-soft">
            或者去 <Link href="/match" className="font-bold text-pink">找搭子</Link> 认识新朋友
          </p>
        </div>
      </div>
    </>
  );
}
