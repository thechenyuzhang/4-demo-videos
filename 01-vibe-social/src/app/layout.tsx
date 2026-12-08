import type { Metadata, Viewport } from "next";
import "@fontsource-variable/outfit";
import "@fontsource-variable/plus-jakarta-sans";
import "./globals.css";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";

export const metadata: Metadata = {
  title: { default: "同频 Vibe · AI 原生兴趣社交", template: "%s · 同频 Vibe" },
  description: "生成式 AI 内容创作 · 智能推荐 · 找到和你同频的人",
};

export const viewport: Viewport = {
  themeColor: "#FAFAF7",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" className="h-full">
      <body className="min-h-full">
        <TooltipProvider delayDuration={200}>{children}</TooltipProvider>
        <Toaster
          position="top-center"
          offset={20}
          toastOptions={{
            classNames: {
              toast: "!rounded-2xl !border-0 !shadow-[var(--shadow-lift)] !bg-white/95 !backdrop-blur-xl !font-sans",
              title: "!font-semibold !text-ink",
              description: "!text-ink-soft",
            },
          }}
        />
      </body>
    </html>
  );
}
