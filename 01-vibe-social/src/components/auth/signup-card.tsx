"use client";

import { useState, useTransition } from "react";
import { motion } from "motion/react";
import { ArrowRight, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { createAccount } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const STARTERS = Array.from({ length: 6 }, (_, i) => `/seed/starters/a${i + 1}.webp`);

export function SignupCard() {
  const [name, setName] = useState("");
  const [avatar, setAvatar] = useState(STARTERS[0]);
  const [pending, start] = useTransition();
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const res = await createAccount({ name, avatar });
      if (res && !res.ok) toast.error(res.error);
    });
  };
  return (
    <form onSubmit={submit} className="rounded-[28px] bg-ink p-6 text-white shadow-[var(--shadow-lift)]">
      <h2 className="font-display text-xl font-extrabold">
        新朋友？<span className="text-candy">30 秒</span>开启你的兴趣之旅
      </h2>
      <p className="mt-1 text-sm text-white/60">选个头像、起个昵称，AI 会帮你生成专属兴趣 DNA</p>
      <div className="mt-4 flex gap-2.5">
        {STARTERS.map((src, i) => (
          <motion.button
            type="button"
            key={src}
            whileHover={{ y: -3 }}
            whileTap={{ scale: 0.92 }}
            data-demo={`signup-avatar-${i}`}
            onClick={() => setAvatar(src)}
            className={cn("rounded-full p-[2px] transition-all", avatar === src ? "bg-candy" : "bg-white/10 opacity-70 hover:opacity-100")}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="" className="size-12 rounded-full border-2 border-ink object-cover" />
          </motion.button>
        ))}
      </div>
      <div className="mt-4 flex gap-2">
        <input
          data-demo="signup-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={16}
          placeholder="你的昵称，比如：小林"
          className="h-12 flex-1 rounded-full bg-white/10 px-5 text-base text-white placeholder:text-white/40 outline-none focus:bg-white/15 focus:ring-2 focus:ring-pink/60"
        />
        <Button type="submit" variant="candy" size="xl" disabled={!name.trim() || pending} data-demo="signup-submit">
          {pending ? <Loader2 className="animate-spin" /> : <ArrowRight />}
          开始
        </Button>
      </div>
    </form>
  );
}
