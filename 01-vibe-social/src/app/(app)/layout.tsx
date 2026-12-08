import { requireUser } from "@/lib/session";
import { getNotifications, unreadDMCount, unreadNotificationCount } from "@/lib/queries";
import { RealtimeProvider } from "@/components/realtime/realtime-provider";
import { SideNav } from "@/components/shell/side-nav";
import { MobileTabBar, MobileTopBar } from "@/components/shell/mobile-nav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const me = { id: user.id, handle: user.handle, name: user.name, avatar: user.avatar, interests: user.interests };
  return (
    <RealtimeProvider
      me={me}
      initialNotifications={getNotifications(user.id)}
      initialUnread={unreadNotificationCount(user.id)}
      initialUnreadDM={unreadDMCount(user.id)}
    >
      <MobileTopBar />
      <div className="mx-auto flex max-w-[1480px] gap-6 px-3 sm:px-5 lg:px-8">
        <SideNav />
        <main className="min-w-0 flex-1 pb-28 md:pb-10">{children}</main>
      </div>
      <MobileTabBar />
    </RealtimeProvider>
  );
}
