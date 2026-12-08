import { requireUser } from "@/lib/session";
import { rankForYou } from "@/lib/recommender";
import { getPostCards } from "@/lib/queries";
import { FeedView } from "@/components/feed/feed-view";
import { WithRail } from "@/components/shell/right-rail";

export default async function HomePage() {
  const user = await requireUser();
  const ranked = rankForYou(user.id, { limit: 12 });
  const initial = getPostCards(
    ranked.map((r) => r.id),
    user.id,
    new Map(ranked.map((r) => [r.id, r.why])),
  );
  return (
    <WithRail userId={user.id}>
      <FeedView initial={initial} interests={user.interests} userName={user.name} />
    </WithRail>
  );
}
