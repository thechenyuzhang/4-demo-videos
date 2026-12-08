import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { Logo } from "@/components/common/logo";
import { OnboardingFlow } from "@/components/onboarding/onboarding-flow";

export const metadata = { title: "兴趣冷启动" };

export default async function OnboardingPage() {
  const user = await requireUser({ allowNotOnboarded: true });
  if (user.onboarded) redirect("/");
  return (
    <div className="relative min-h-dvh overflow-hidden">
      <div className="pointer-events-none absolute -top-32 right-0 size-[480px] rounded-full bg-pink/15 blur-3xl" />
      <div className="pointer-events-none absolute bottom-0 -left-32 size-[480px] rounded-full bg-violet/15 blur-3xl" />
      <div className="relative mx-auto max-w-[1240px] px-5 py-8 lg:py-12">
        <Logo />
        <div className="mt-8">
          <OnboardingFlow me={{ name: user.name, avatar: user.avatar }} />
        </div>
      </div>
    </div>
  );
}
