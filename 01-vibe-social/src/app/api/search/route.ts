import { aiErrorResponse, assertOllama } from "@/lib/ai/provider";
import { semanticSearch } from "@/lib/search";
import { getSessionUserId } from "@/lib/session";

export async function GET(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return Response.json({ error: "请先登录" }, { status: 401 });
  const q = new URL(req.url).searchParams.get("q")?.trim().slice(0, 100);
  if (!q) return Response.json({ error: "请输入搜索内容" }, { status: 400 });
  try {
    await assertOllama();
    return Response.json(await semanticSearch(q, userId));
  } catch (e) {
    return aiErrorResponse(e);
  }
}
