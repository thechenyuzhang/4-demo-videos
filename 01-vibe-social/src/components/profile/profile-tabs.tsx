"use client";

import { useState } from "react";
import { motion } from "motion/react";
import type { PostCardData } from "@/lib/types";
import { Masonry } from "@/components/feed/masonry";
import { cn } from "@/lib/utils";

export function ProfileTabs({ tabs }: { tabs: { key: string; label: string; items: PostCardData[]; empty: string }[] }) {
  const [active, setActive] = useState(tabs[0].key);
  const tab = tabs.find((t) => t.key === active)!;
  return (
    <div>
      <div className="mb-5 flex gap-1 rounded-full bg-white p-1 shadow-[var(--shadow-soft)] w-fit">
        {tabs.map((t) => (
          <button key={t.key} onClick={() => setActive(t.key)} data-demo={`profile-tab-${t.key}`} className={cn("relative rounded-full px-5 py-2 text-sm font-bold", active === t.key ? "text-white" : "text-ink-soft hover:text-ink")}>
            {active === t.key && <motion.span layoutId="profile-tab" className="absolute inset-0 rounded-full bg-ink" transition={{ type: "spring", stiffness: 420, damping: 32 }} />}
            <span className="relative">
              {t.label} {t.items.length}
            </span>
          </button>
        ))}
      </div>
      {tab.items.length ? <Masonry key={tab.key} items={tab.items} /> : <p className="rounded-[28px] bg-white py-16 text-center text-ink-faint shadow-[var(--shadow-soft)]">{tab.empty}</p>}
    </div>
  );
}
