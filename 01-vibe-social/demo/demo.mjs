// 同频 Vibe — scripted product demo (tools/demo-recorder).
//   ./dev.sh                      # app on :4100 (+ Ollama, imagegen sidecar)
//   node demo/demo.mjs            # → videos/01-vibe-social.mp4
//   DEMO_DRY=1 node demo/demo.mjs # run the story without recording
import { record } from "../../tools/demo-recorder/index.mjs";

const BASE = process.env.VIBE_URL ?? "http://localhost:4100";
const AI = { timeout: 120_000 };
const COVER = { timeout: 300_000 }; // SDXL-Turbo is shared with other projects; usually ~5 s per image

/** A second, off-screen browser user — drives the other side of realtime features. */
async function secondUser(demo, handle) {
  const ctx = await demo.browser.newContext({ viewport: { width: 1280, height: 800 }, locale: "zh-CN" });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/login`);
  await page.click(`[data-demo="login-${handle}"]`);
  await page.waitForURL(`${BASE}/`);
  return page;
}

await record(
  {
    name: "01-vibe-social",
    url: `${BASE}/login`,
    accent: "#FF3D7F",
    accent2: "#7C5CFF",
    intro: {
      kicker: "Project 01 · Demo",
      title: "同频 Vibe",
      subtitle: "AI 原生兴趣社交平台 · 生成式 AI 内容创作 · 智能推荐 · 全栈开发",
      chips: ["Next.js 16", "React 19", "Vercel AI SDK 7", "Ollama · Qwen3", "SDXL-Turbo", "Drizzle + SQLite", "SSE 实时"],
    },
  },
  async (demo) => {
    const page = demo.page;
    // Deterministic starting state, then reload the login page.
    await page.request.post(`${BASE}/api/admin/reset`);
    await page.goto(`${BASE}/login`, { waitUntil: "load" });

    // ── 01 登录 / 注册 ─────────────────────────────────────────────────────
    await demo.chapter("登录 · 新用户注册", "可以一键切换种子用户，也可以注册一个新身份");
    await demo.caption("16 位种子用户，各有完整的兴趣画像、笔记和社交关系", { sub: "Drizzle ORM + SQLite · 固定随机种子，可反复重置" });
    await demo.hover('[data-demo="login-ajie"]', { holdMs: 900 });
    await demo.click('[data-demo="signup-avatar-2"]');
    await demo.type('[data-demo="signup-name"]', "小林");
    await demo.click('[data-demo="signup-submit"]');
    await page.waitForURL("**/onboarding");

    // ── 02 兴趣冷启动 ──────────────────────────────────────────────────────
    await demo.chapter("兴趣冷启动", "选几个兴趣 → AI 生成你的「兴趣 DNA」");
    for (const tag of ["摄影", "徒步", "咖啡", "露营", "猫"]) await demo.click(`[data-demo="interest-${tag}"]`, { after: 280 });
    await demo.click('[data-demo="generate-dna"]');
    await demo.caption("AI 正在流式生成人设卡：昵称 · 称号 · 签名 · 话题", { sub: "AI SDK streamText + Output.object（Zod schema）· 本地 qwen3:4b-instruct" });
    await demo.waitFor('[data-demo="persona-card"][data-state="done"]', AI);
    await demo.highlight('[data-demo="persona-card"]', 1800);
    await demo.waitFor('[data-demo="onboarding-recs"] [data-demo^="rec-user-"]', AI);
    await demo.caption("用兴趣 DNA 的向量去匹配圈子和同频的人", { sub: "qwen3-embedding 1024 维 · 余弦相似度" });
    await demo.highlight('[data-demo="onboarding-recs"]', 2200);
    await demo.click('[data-demo="finish-onboarding"]');
    await page.waitForURL(`${BASE}/`, { timeout: 60_000 });

    // ── 03 For You 推荐流 ──────────────────────────────────────────────────
    await demo.chapter("For You 推荐流", "混合推荐 · 可解释 · 实时学习你的口味");
    await demo.waitFor('[data-demo="feed-grid"] [data-demo="why-chip"]');
    await demo.caption("每张卡片都写明「为什么推荐给你」", { sub: "0.56·相似度 + 0.14·热度 + 0.16·新鲜度 + 社交信号 → MMR 多样性重排" });
    await demo.highlight(page.locator('[data-demo="why-chip"]').first(), 1800);
    await demo.click('[data-demo="algo-info"]');
    await demo.wait(2600);
    await demo.press("Escape");
    await demo.caption("点赞两篇笔记，兴趣向量立刻更新", { sub: "taste = profile ⊕ 0.3·liked ⊕ 0.45·saved（越新的权重越高）" });
    const likes = page.locator('[data-demo="feed-grid"] [data-demo^="like-p"]');
    await demo.click(likes.nth(0), { after: 900 });
    await demo.click(likes.nth(1), { after: 600 });
    await demo.waitFor('[data-demo="feed-updated"]', { timeout: 15_000 });
    await demo.highlight('[data-demo="feed-updated"]', 1400);
    await demo.click('[data-demo="feed-updated"]', { after: 1800 });
    await demo.caption("重新排序：和你刚赞过的笔记相似的内容浮了上来", { sub: "卡片以弹簧动画移动到新位置 · 已赞过的笔记下沉" });
    await demo.highlight(page.locator('[data-demo="why-chip"]', { hasText: "赞过" }).first(), 2200);
    await demo.click('[data-demo="feed-tab-hot"]', { after: 1600 });
    await demo.click('[data-demo="feed-tab-foryou"]', { after: 900 });

    // ── 04 AI 创作工坊 ─────────────────────────────────────────────────────
    await demo.chapter("AI 创作工坊", "一句灵感 → 结构化笔记 → AI 封面 → 发布");
    await demo.click('[data-demo="nav-create"]');
    await demo.type('[data-demo="idea-input"]', "周六去安吉云上草原露营，傍晚的云海超震撼，山顶风很大记得带外套", { delay: 45 });
    await demo.click('[data-demo="tone-xhs"]');
    await demo.click('[data-demo="compose"]');
    await demo.caption("流式生成标题、正文和话题标签，逐字出现", { sub: "useObject ↔ streamText + Output.object · 小红书风语气" });
    await demo.waitFor('[data-demo="draft-editor"][data-state="done"]', AI);
    await demo.wait(1200);
    await demo.click('[data-demo="polish"]');
    await demo.caption("AI 润色：保留原意，让文字更有画面感", { sub: "useCompletion · 文本流" });
    await demo.waitFor('[data-demo="draft-editor"][data-state="done"]', AI);
    await demo.click('[data-demo="continue"]');
    await demo.caption("AI 续写：顺着语气再补一段");
    await demo.waitFor('[data-demo="draft-editor"][data-state="done"]', AI);
    await demo.click('[data-demo="style-film"]');
    await demo.click('[data-demo="gen-covers"]');
    await demo.caption("AI 封面：先把中文笔记翻译成英文画面描述，再叠加「胶片摄影」风格", { sub: "本地 SDXL-Turbo · 同一主题、不同种子生成 3 张候选" });
    // Covers arrive one by one. Wait for the first, give the rest 45 s (the sidecar is shared and can be slow), then pick.
    await demo.waitFor('[data-demo="cover-option-0"][data-state="done"]', COVER);
    await demo.waitFor('[data-demo="cover-grid"][data-state="done"]', { timeout: 45_000 }).catch(() => {});
    const ready = page.locator('[data-demo^="cover-option-"][data-state="done"]');
    await demo.click((await ready.count()) > 1 ? ready.nth(1) : ready.first(), { after: 900 });
    await demo.highlight('[data-demo="circle-suggestions"]', 1600);
    await demo.caption("根据语义自动推荐要发布的圈子；发布后实时推送给口味相近的用户");
    await demo.click('[data-demo="publish"]');
    await page.waitForURL(/\/post\/[^/]+$/, { timeout: 60_000 });
    const newPostId = page.url().split("/post/")[1];
    await demo.wait(2200);

    // ── 05 笔记互动 ────────────────────────────────────────────────────────
    await demo.chapter("笔记详情 · AI 评论助手", "评论区总结 · 智能回复建议");
    // page.goto, not demo.goto: the open SSE stream means "networkidle" never arrives
    await page.goto(`${BASE}/post/p02`, { waitUntil: "load" });
    await demo.wait(600);
    await demo.click('[data-demo="summarize-comments"]');
    await demo.caption("一键总结评论区的高频观点", { sub: "流式输出 · 只依据真实评论内容" });
    await demo.waitFor('[data-demo="comment-summary"][data-state="done"]', AI);
    await demo.wait(1200);
    await demo.click('[data-demo="ai-reply"]');
    await demo.caption("不知道怎么回？AI 根据笔记和评论给出 3 条回复建议");
    await demo.waitFor('[data-demo="reply-suggestions"][data-state="done"]', AI);
    await demo.click('[data-demo="reply-chip-0"]');
    await demo.click('[data-demo="comment-submit"]', { after: 1000 });
    if ((await page.getAttribute('[data-demo="like-p02"]', "data-liked")) !== "true") await demo.click('[data-demo="like-p02"]', { after: 900 });
    await demo.click('[data-demo="save-post"]', { after: 1200 });

    // ── 06 兴趣圈 + AI 圈主 ────────────────────────────────────────────────
    await demo.chapter("兴趣圈 · AI 圈主", "实时讨论区 · 有性格的 AI 圈主");
    await demo.click('[data-demo="nav-circles"]');
    await demo.wait(900);
    await demo.click('[data-demo="circle-card-camping-life"]');
    await page.waitForURL("**/circles/camping-life");
    await demo.waitFor('[data-demo="circle-chat"]');
    if ((await page.getAttribute('[data-demo="join-camping-life"]', "data-joined")) !== "true") {
      await demo.click('[data-demo="join-camping-life"]', { after: 400 });
    }
    await demo.waitFor('[data-demo="circle-chat-input"]', { timeout: 15_000 });
    await demo.wait(800);
    await demo.type('[data-demo="circle-chat-input"]', "@圈主 第一次露营，新手需要准备哪些装备？", { delay: 45 });
    await demo.click('[data-demo="circle-chat-send"]');
    await demo.caption("AI 圈主按自己的人设作答，每个在线成员都能看到它逐字回复", { sub: "Server Action + after() → streamText → SSE 广播", position: "top" });
    await demo.waitFor('[data-demo="circle-bot-streaming"]', AI);
    await demo.waitFor('[data-demo="circle-bot-streaming"]', { ...AI, state: "detached" });
    await demo.wait(1800);

    // ── 07 找搭子 + 实时私信 ───────────────────────────────────────────────
    await demo.chapter("找搭子 · 实时私信", "Embedding 匹配 · AI 破冰 · SSE 实时聊天");
    await demo.click('[data-demo="nav-match"]');
    const firstCard = page.locator('[data-demo^="match-card-"]').first();
    await firstCard.waitFor();
    const handle = (await firstCard.getAttribute("data-demo")).replace("match-card-", "");
    await demo.caption("同频指数 = 兴趣向量相似度 × 0.75 + 兴趣标签重合度 × 0.25");
    await demo.highlight(firstCard, 1600);
    await demo.click(`[data-demo="gen-icebreaker-${handle}"]`);
    await demo.caption("AI 根据你们的共同兴趣和对方的笔记，写一句不尴尬的开场白");
    await demo.waitFor(`[data-demo="icebreaker-${handle}"][data-state="done"]`, AI);
    await demo.wait(1400);
    await demo.click(`[data-demo="say-hi-${handle}"]`);
    await page.waitForURL(/\/messages\/.+/, { timeout: 30_000 });
    const conversationUrl = page.url().split("?")[0];
    const other = await secondUser(demo, handle);
    await other.goto(conversationUrl);
    await demo.caption("开场白已经填好，直接发送", { position: "top" });
    await demo.click('[data-demo="dm-send"]', { after: 1200 });
    // the other user (another browser) reads it and replies
    await other.waitForSelector('[data-demo="dm-theirs"]');
    await other.click('[data-demo="dm-input"]');
    await other.keyboard.type("哈哈好呀！我周末正好想去西山，你有带相机吗？", { delay: 120 });
    await demo.caption("对方正在另一个浏览器里输入…", { sub: "typing 事件 · Server-Sent Events", position: "top" });
    await demo.waitFor('[data-demo="typing-indicator"]', { timeout: 15_000 });
    await demo.highlight('[data-demo="typing-indicator"]', 1200);
    await other.click('[data-demo="dm-send"]');
    await demo.waitFor('[data-demo="dm-theirs"] >> text=西山', { timeout: 15_000 });
    await demo.caption("收到新消息后，AI 自动给出回复建议", { sub: "useObject · 读取最近的对话上下文", position: "top" });
    await demo.waitFor('[data-demo="dm-suggestions"][data-state="done"]', AI);
    await demo.click('[data-demo="dm-chip-0"]');
    await demo.click('[data-demo="dm-send"]', { after: 1500 });

    // ── 08 语义搜索 ────────────────────────────────────────────────────────
    await demo.chapter("语义搜索", "用一句话找笔记、找人、找圈子");
    await demo.click('[data-demo="nav-search"]');
    await demo.type('[data-demo="search-input"]', "适合周末一个人去的安静咖啡馆", { delay: 50 });
    await demo.click('[data-demo="search-submit"]');
    await demo.caption("不靠关键词匹配，按语义检索；AI 只依据检索到的笔记作答", { sub: "query embedding → 余弦相似度 + 关键词加权 → RAG 总结" });
    await demo.waitFor('[data-demo="search-results"]', AI);
    await demo.waitFor('[data-demo="search-answer"][data-state="done"]', AI);
    await demo.highlight('[data-demo="search-answer"]', 1800);
    await demo.scroll(560);
    await demo.wait(1600);

    // ── 09 实时通知 + 个人主页 ─────────────────────────────────────────────
    await demo.chapter("实时通知 · 个人主页", "兴趣雷达 · 笔记 / 收藏 / 赞过");
    await demo.click('[data-demo="nav-profile"]');
    await demo.waitFor('[data-demo="interest-radar"]');
    await demo.caption("兴趣雷达：综合兴趣标签和发布、收藏、点赞行为计算");
    await demo.highlight('[data-demo="interest-radar"]', 1800);
    // the other user likes 小林's freshly published post → live notification
    await other.goto(`${BASE}/post/${newPostId}`);
    await other.click(`[data-demo="like-${newPostId}"]`);
    await demo.caption("有人赞了你刚发布的笔记，通知实时送达", { sub: "SSE 推送 · toast + 铃铛角标" });
    await demo.waitFor('[data-demo="notification-count"]', { timeout: 15_000 });
    await demo.wait(1200);
    await demo.click('[data-demo="notification-bell"]', { after: 2400 });
    await demo.press("Escape");
    await demo.click('[data-demo="profile-tab-saved"]', { after: 1400 });
    await demo.click('[data-demo="profile-tab-posts"]', { after: 1400 });
    await other.context().close();

    await demo.finish({
      outro: {
        kicker: "同频 Vibe",
        title: "找到和你同频的人",
        subtitle: "生成式 AI 内容创作 · 智能推荐 · 全栈开发",
        lines: ["Next.js 16 · React 19 · AI SDK 7 · Drizzle + SQLite · SSE", "Ollama Qwen3 + SDXL-Turbo · 全部本地运行，零云端调用"],
      },
    });
  },
);
