import { requireUser } from "@/lib/session";
import { getConversations } from "@/lib/queries";
import { ConversationList } from "@/components/messages/conversation-list";

export default async function MessagesLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const convs = getConversations(user.id);
  return (
    <div className="pt-4 md:pt-6">
      <div className="grid h-[calc(100dvh-140px)] min-h-[560px] grid-rows-[minmax(0,1fr)] overflow-hidden rounded-[30px] bg-white shadow-[var(--shadow-soft)] md:h-[calc(100dvh-48px)] md:grid-cols-[320px_minmax(0,1fr)]">
        <div className="hidden min-h-0 border-r border-border/70 md:block">
          <ConversationList initial={convs} />
        </div>
        <div className="min-h-0 min-w-0">{children}</div>
      </div>
    </div>
  );
}
