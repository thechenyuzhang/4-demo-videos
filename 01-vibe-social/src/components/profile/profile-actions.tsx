"use client";

import { useState, useTransition } from "react";
import { MessageCircle, UserPlus, Check } from "lucide-react";
import { openConversation, toggleFollow } from "@/app/actions";
import { Button } from "@/components/ui/button";

export function ProfileActions({ userId, following: initial, followers }: { userId: string; following: boolean; followers: number }) {
  const [following, setFollowing] = useState(initial);
  const [count, setCount] = useState(followers);
  const [pending, start] = useTransition();
  return (
    <div className="flex items-center gap-2">
      <Button
        variant={following ? "soft" : "candy"}
        size="lg"
        disabled={pending}
        data-demo="profile-follow"
        onClick={() =>
          start(async () => {
            const r = await toggleFollow(userId);
            if (r.ok) {
              setFollowing(r.following);
              setCount((c) => c + (r.following ? 1 : -1));
            }
          })
        }
      >
        {following ? <Check /> : <UserPlus />} {following ? "已关注" : "关注"} · {count}
      </Button>
      <form action={openConversation.bind(null, userId, "")}>
        <Button variant="soft" size="lg" type="submit" data-demo="profile-message">
          <MessageCircle /> 私信
        </Button>
      </form>
    </div>
  );
}
