import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { assertImagegen, generateAvatar, ImageUnavailableError } from "@/lib/ai/images";
import { aiErrorResponse } from "@/lib/ai/provider";
import { getSessionUserId } from "@/lib/session";

/** Visual props per interest so the generated avatar reflects the user's 兴趣 DNA. */
const PROPS: Record<string, string> = {
  摄影: "a vintage film camera around the neck", 徒步: "a hiking backpack and a beanie", 咖啡: "holding a latte cup",
  桌游: "holding colorful dice", 编程: "headphones and a laptop sticker", "AI 绘画": "a glowing digital paintbrush",
  独立音乐: "an electric guitar strap", 电影: "3d movie glasses on the head", 健身: "a sporty headband", 猫: "a cute cat on the shoulder",
  旅行: "a travel map sticker", 美食: "holding a bowl of noodles", 露营: "a cozy camping flannel shirt", 手作: "knitting yarn",
  阅读: "a book under the arm", 烘焙: "a baker apron with flour", 城市漫步: "a tote bag", 植物: "a small potted plant",
  滑板: "a skateboard", 动漫: "anime pins on the jacket", 播客: "a podcast microphone", 数码: "smart glasses", 穿搭: "trendy streetwear",
  瑜伽: "a yoga mat on the back",
};

const input = z.object({ seed: z.number().int().min(0).max(2_000_000_000), interests: z.array(z.string()).max(12).optional() });

export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return Response.json({ error: "请先登录" }, { status: 401 });
  try {
    const { seed, interests } = input.parse(await req.json());
    await assertImagegen();
    const me = db.select().from(schema.users).where(eq(schema.users.id, userId)).get()!;
    const props = (interests?.length ? interests : me.interests).slice(0, 2).map((i) => PROPS[i]).filter(Boolean).join(" and ");
    const who = seed % 2 === 0 ? "a cheerful young woman with stylish hair" : "a friendly young man with a playful smile";
    const url = await generateAvatar(`${who}${props ? `, with ${props}` : ""}`, seed);
    db.update(schema.users).set({ avatar: url }).where(eq(schema.users.id, userId)).run();
    return Response.json({ url });
  } catch (e) {
    if (e instanceof ImageUnavailableError) return Response.json({ error: e.message }, { status: 503 });
    return aiErrorResponse(e);
  }
}
