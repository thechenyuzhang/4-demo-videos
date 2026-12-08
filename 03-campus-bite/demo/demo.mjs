// 食刻 CampusBite — scripted two-pane product demo (tools/demo-recorder).
//
//   ./dev.sh                       # API :4302 · 商家端 :4301 · 学生端 Expo Web :4300
//   node demo/demo.mjs             # → videos/03-campus-bite.mp4 (repo root)
//   DEMO_DRY=1 node demo/demo.mjs  # run the whole story without recording
//   DEMO_SHOTS=/tmp/shots DEMO_DRY=1 node demo/demo.mjs   # + a stage screenshot per step
//
// Left pane: the Expo student app (same code ships to iOS / Android).
// Right pane: the merchant console. Everything talks to the local Go API; the AI
// assistant runs on the local Ollama model qwen3:4b-instruct-8k (num_ctx 8192).
import fs from 'node:fs/promises';
import path from 'node:path';
import { record } from '../../tools/demo-recorder/index.mjs';

const API = process.env.CAMPUSBITE_API ?? 'http://localhost:4302';
const STUDENT = process.env.CAMPUSBITE_STUDENT_URL ?? 'http://localhost:4300';
const MERCHANT = process.env.CAMPUSBITE_MERCHANT_URL ?? 'http://localhost:4301';
const ADMIN_TOKEN = process.env.ADMIN_TOKEN ?? 'campusbite-demo-admin';
const SHOTS = process.env.DEMO_SHOTS;

const AI = { timeout: 150_000 };
const SLOW = { timeout: 60_000 };

const dd = (v) => `[data-demo="${v}"]`;

// Deterministic starting state: re-seed the database before the browser opens.
{
  const res = await fetch(`${API}/api/v1/admin/reset`, { method: 'POST', headers: { 'X-Admin-Token': ADMIN_TOKEN } });
  if (!res.ok) throw new Error(`reset failed: ${res.status} ${await res.text()} — is ./dev.sh running?`);
}

await record(
  {
    name: '03-campus-bite',
    accent: '#FF5A36',
    accent2: '#FFB020',
    intro: {
      kicker: 'Project 03 · Demo',
      title: '食刻 CampusBite',
      subtitle: '云原生校园点餐平台 · Web 与移动端全栈开发 · 云端部署上线',
      chips: ['Go 1.26 · chi · pgx', 'PostgreSQL + Redis', 'WebSocket 实时推送', 'Expo SDK 58 · iOS / Android / Web', 'React 19 · Tailwind v4 · shadcn/ui', 'Eino + Ollama 工具调用', 'Docker · K8s · Helm · GitHub Actions'],
    },
    stage: {
      title: '食刻 CampusBite',
      subtitle: '学生端下单 · 商家端实时接单',
      left: { url: `${STUDENT}/`, label: '学生端 · Expo App（iOS / Android / Web）' },
      right: { url: `${MERCHANT}/`, label: '商家端 · 实时订单看板' },
    },
  },
  async (demo) => {
    /** Visible element in a pane (inactive stack screens stay mounted but hidden). */
    const L = (sel, opts) => demo.left.locator(`${sel}:visible`, opts).first();
    const R = (sel, opts) => demo.right.locator(`${sel}:visible`, opts).first();
    let shotNo = 0;
    const snap = async (name) => {
      if (!SHOTS) return;
      await fs.mkdir(SHOTS, { recursive: true });
      await demo.page.screenshot({ path: path.join(SHOTS, `${String(++shotNo).padStart(2, '0')}-${name}.png`) });
    };
    const leftPath = () => demo.frame('left').evaluate(() => location.pathname);
    const toast = async (ms = 1400) => {
      await demo.waitFor(L(dd('toast')), SLOW);
      await demo.highlight(L(dd('toast')), ms);
    };

    // ── 01 双端登录 ───────────────────────────────────────────────────────
    await demo.chapter('双端登录', '学生用学号登录 · 商家用窗口账号登录', { kicker: 'Feature 01' });
    await demo.caption('学生端是一套 Expo 代码：同时打包 iOS、Android，也能直接跑在浏览器里', { sub: 'Expo SDK 58 · Expo Router · React Native 0.88 · TanStack Query' });
    await demo.waitFor(L(dd('login-username')), SLOW);
    await demo.type(L(dd('login-password')), 'campus123', { delay: 70 });
    await demo.click(L(dd('login-submit')));
    await demo.caption('商家端：React 19 + Vite + Tailwind v4 + shadcn/ui', { sub: 'JWT 区分 student / merchant 角色 · bcrypt 密码哈希 · 登录接口限流' });
    await demo.click(R(dd('login-submit')));
    await demo.waitFor(R(dd('board')), SLOW);
    await demo.waitFor(L(dd('greeting')), SLOW);
    await demo.highlight(R(dd('realtime-status')), 1400);
    await snap('login');

    // ── 02 首页 · 实时排队 ────────────────────────────────────────────────
    await demo.chapter('首页 · 实时排队', '每个窗口的预计等待时间都在实时变化', { kicker: 'Feature 02' });
    await demo.caption('预计等待 =（排队单数 ÷ 出餐能力 + 1）× 平均出餐时长', { sub: '店铺 / 菜单数据走 Redis 缓存 · 队列一变就通过 WebSocket 推给所有在线学生' });
    await demo.highlight(L(dd('live')), 1200);
    await demo.scroll(360, { target: L(dd('ai-entry')) });
    await demo.highlight(L(dd('wait-1')), 1600);
    await demo.highlight(L(dd('wait-2')), 1200);
    await snap('home');
    await demo.caption('全校搜索：一次搜遍 6 个窗口的 60 道菜', { sub: '店铺 + 菜品多关键词匹配 · 菜品目录走 Redis 缓存 · 结果带上各窗口的等待时间' });
    await demo.scroll(-600, { target: L(dd('greeting')) });
    await demo.click(L(dd('search-entry')));
    await demo.type(L(dd('search-input')), '牛肉', { delay: 120 });
    await demo.waitFor(L('[data-demo^="search-dish-"]'), SLOW);
    await demo.wait(1600);
    await snap('search');
    await demo.click(L(dd('back')));
    await demo.click(L(dd('shop-1')));

    // ── 03 点单 · 规格定制 ───────────────────────────────────────────────
    await demo.chapter('点单 · 规格定制', '分类吸顶 · 规格弹层 · 乐观更新的购物车', { kicker: 'Feature 03' });
    await demo.waitFor(L(dd('dish-1')), SLOW);
    await demo.caption('先收藏这家窗口，再给麻辣香锅选规格', { sub: '辣度单选 · 大份加价 · 价格实时计算' });
    await demo.click(L(dd('favorite')));
    await demo.click(L(dd('dish-1-plus')));
    await demo.waitFor(L(dd('sheet-add')));
    await demo.click(L(dd('opt-特辣')), { after: 400 });
    await demo.click(L(dd('opt-大份')), { after: 400 });
    await demo.highlight(L(dd('sheet-price')), 1200);
    await snap('sheet');
    await demo.click(L(dd('sheet-add')));
    await demo.caption('没有规格的菜直接「+」，购物车先乐观更新、再和服务端对齐', { sub: '购物车存在 Redis Hash · 按窗口分组结算' });
    await demo.click(L(dd('dish-9-plus')));
    await demo.highlight(L(dd('cart-bar')), 1400);
    await snap('cart-bar');
    await demo.click(L(dd('cart-checkout')));

    // ── 04 结算 · 校园卡支付 ─────────────────────────────────────────────
    await demo.chapter('结算 · 校园卡支付', '自动选最优优惠券 · 预约取餐时段', { kicker: 'Feature 04' });
    await demo.waitFor(L(dd('place-order')), SLOW);
    await demo.caption('「满 30 减 8」已经自动帮你选好；也可以预约 12:30 再取', { sub: '下单 = 一个 PostgreSQL 事务：核销优惠券 · 扣校园卡余额 · 写订单 · 生成取餐码' });
    await demo.highlight(L(dd('coupon-applied')), 1500);
    await demo.highlight(L(dd('slot-0')), 1000);
    await demo.click(L(dd('note-不要香菜')), { after: 300 });
    await demo.click(L(dd('pay-campus_card')), { after: 300 });
    await demo.highlight(L(dd('checkout-total')), 1200);
    await snap('checkout');
    await demo.click(L(dd('place-order')));
    await demo.waitFor(L(`${dd('pay-overlay')}[data-state="done"]`), SLOW);
    await snap('paid');
    await demo.waitFor(L(dd('pickup-card')), SLOW);
    const orderId = Number((await leftPath()).split('/').pop());
    if (!orderId) throw new Error('could not read the new order id from the phone URL');

    // ── 05 商家实时接单 ──────────────────────────────────────────────────
    await demo.chapter('商家实时接单', '新订单秒级推到看板 · 状态一变学生端立刻知道', { kicker: 'Feature 05' });
    const card = demo.right.locator(`${dd('order-card')}[data-order-id="${orderId}"]`);
    await demo.waitFor(card, SLOW);
    await demo.caption('新订单通过 WebSocket 推到商家看板，带 NEW 标记和提示音', { sub: 'Go 服务端 Hub 按 merchant / user 频道广播 · Redis Pub/Sub 支持多副本' });
    await demo.highlight(card, 1600);
    await snap('board-new');
    await demo.clearCaption(); // keep the lower half of the board visible while clicking
    await demo.click(card.locator(dd('order-accept')));
    await demo.waitFor(L(`${dd('order-status')}[data-state="accepted"]`), SLOW);
    await demo.caption('学生手机上立刻收到「已接单」，进度条和排队位次同步更新');
    await toast(1400);
    await demo.clearCaption();
    await demo.click(card.locator(dd('order-start')));
    await demo.waitFor(L(`${dd('order-status')}[data-state="preparing"]`), SLOW);
    await demo.highlight(L(dd('order-status')), 1400);
    await snap('preparing');
    await demo.click(card.locator(dd('order-ready')));
    await demo.waitFor(L(`${dd('order-status')}[data-state="ready"]`), SLOW);
    await demo.caption('出餐了！取餐码和取餐地点直接推送到手机', { sub: '状态机：placed → accepted → preparing → ready → completed' });
    await toast(1400);
    await demo.highlight(L(dd('pickup-code')), 1400);
    await snap('ready');
    await demo.click(L(dd('order-confirm')));
    await demo.waitFor(L(`${dd('order-status')}[data-state="completed"]`), SLOW);
    await demo.waitFor(card, { state: 'detached', timeout: 60_000 });
    await demo.caption('同学点「我已取餐」完成核销，订单从看板移入「今日已完成」');
    await demo.highlight(R(dd('column-completed')), 1400);

    // ── 06 评价 · 商家回复 ───────────────────────────────────────────────
    await demo.chapter('评价 · 商家回复', '星级 + 标签 + 文字 · 商家回复实时通知', { kicker: 'Feature 06' });
    await demo.click(L(dd('order-review')));
    await demo.waitFor(L(dd('review-submit')), SLOW);
    await demo.click(L(dd('star-5')), { after: 400 });
    await demo.click(L(dd('tag-味道赞')), { after: 250 });
    await demo.click(L(dd('tag-出餐快')), { after: 250 });
    await demo.click(L(dd('tag-辣度刚好')), { after: 250 });
    const reviewText = '特辣够劲，大份很满足，预约取餐完全不用排队！';
    await demo.type(L(dd('review-content')), reviewText, { delay: 70 });
    await snap('review');
    await demo.click(L(dd('review-submit')));
    await demo.waitFor(L(dd('my-review')), SLOW);
    await demo.caption('商家端「评价管理」：一键模板回复，评分分布和标签统计同步更新');
    await demo.click(R(dd('nav-reviews')));
    const rcard = demo.right.locator(dd('review-card'), { hasText: '特辣够劲' }).first();
    await demo.waitFor(rcard, SLOW);
    await demo.highlight(rcard, 1200);
    await demo.click(rcard.locator(dd('review-template')).first(), { after: 500 });
    await snap('reply');
    await demo.click(rcard.locator(dd('review-reply-submit')));
    await demo.caption('学生端收到「商家回复了你的评价」', { sub: 'review.replied 事件 → 失效对应的 TanStack Query 缓存 → 页面自动刷新' });
    await toast(1400);
    await demo.waitFor(L(dd('merchant-reply')), SLOW);
    await demo.highlight(L(dd('merchant-reply')), 1600);
    await snap('replied');

    // ── 07 改价 · 售罄 实时同步 ──────────────────────────────────────────
    await demo.chapter('改价 · 售罄 实时同步', '商家改一下菜单，所有学生的屏幕立刻跟着变', { kicker: 'Feature 07' });
    await demo.click(L(dd('back')));
    await demo.waitFor(L(dd('dish-1')), SLOW);
    await demo.click(R(dd('nav-menu')));
    const row1 = demo.right.locator(`${dd('dish-row')}[data-dish-id="1"]`);
    await demo.waitFor(row1, SLOW);
    await demo.caption('麻辣香锅限时降价 ¥26 → ¥22', { sub: 'PATCH /merchant/dishes/1 → menu.updated 广播' });
    await demo.type(row1.locator(dd('dish-price')), '22', { clear: true, enter: true });
    await demo.waitFor(L(`${dd('dish-1')}[data-price="2200"]`), SLOW);
    await demo.highlight(L(dd('dish-1')), 1600);
    await snap('price');
    await demo.caption('小炒黄牛肉卖完了 → 一键售罄，学生端立刻置灰、不能再下单');
    const row2 = demo.right.locator(`${dd('dish-row')}[data-dish-id="2"]`);
    await demo.click(row2.locator(dd('dish-soldout')));
    await demo.waitFor(L(`${dd('dish-2')}[data-soldout="true"]`), SLOW);
    await demo.highlight(L(dd('dish-2')), 1600);
    await snap('soldout');

    // ── 08 出餐能力 · 排队预估 ───────────────────────────────────────────
    await demo.chapter('出餐能力 · 排队预估', '午高峰少了一位师傅？调一下出餐能力', { kicker: 'Feature 08' });
    await demo.click(R(dd('nav-store')));
    await demo.waitFor(R(dd('store-save')), SLOW);
    await demo.scroll(-800, { target: L(dd('dish-1')) });
    await demo.highlight(L(dd('shop-wait')), 1200);
    await demo.caption('同时出餐能力 3 单 → 1 单，右侧先预览新的等待时间', { sub: 'PATCH /merchant/store → 店铺缓存失效 → 新的等待时间广播给学生端' });
    await demo.click(R(dd('store-capacity-dec')), { after: 350 });
    await demo.click(R(dd('store-capacity-dec')), { after: 500 });
    await demo.highlight(R(dd('store-wait-preview')), 1400);
    await demo.click(R(dd('store-save')));
    await demo.caption('学生端的「预计等待」跟着跳变，避免高峰期白等');
    await demo.wait(900);
    await demo.highlight(L(dd('shop-wait')), 1800);
    await snap('capacity');

    // ── 09 AI 点餐助手 ──────────────────────────────────────────────────
    await demo.chapter('AI 点餐助手', '一句话：推荐 → 选规格 → 加购 → 去结算', { kicker: 'Feature 09' });
    await demo.click(L(dd('back')));
    await demo.waitFor(L(dd('ai-entry')), SLOW);
    await demo.click(L(dd('ai-entry')));
    await demo.waitFor(L(dd('ai-input')), SLOW);
    await demo.caption('Eino 工具调用 + 本地 Ollama qwen3:4b-instruct-8k（num_ctx 8192）', { sub: '工具：recommend · search_menu · estimate_wait · add_to_cart —— 全部读真实数据库，零云端调用' });
    await demo.type(L(dd('ai-input')), '赶时间，想吃点辣的面，20 块以内', { delay: 90 });
    await demo.click(L(dd('ai-send')));
    await demo.waitFor(L(dd('ai-tool')), AI);
    await demo.highlight(L(dd('ai-tool')), 1000, { wait: false });
    await demo.waitFor(L(dd('ai-dishes')), AI);
    await demo.waitFor(L(`${dd('ai-send')}[data-busy="false"]`), AI);
    await demo.highlight(L(dd('ai-dishes')), 1600);
    await snap('ai-recommend');
    await demo.caption('继续用大白话追加要求：AI 自己把「微辣、加卤蛋」映射成菜品规格', { sub: 'add_to_cart 工具 → 规格匹配（含同义词）→ 写入购物车 → 流式返回 NDJSON 卡片' });
    await demo.type(L(dd('ai-input')), '就要兰州牛肉拉面，微辣加个卤蛋，帮我加到购物车', { delay: 80 });
    await demo.click(L(dd('ai-send')));
    await demo.waitFor(L(dd('ai-cart')), AI);
    await demo.waitFor(L(`${dd('ai-send')}[data-busy="false"]`), AI);
    await demo.highlight(L(dd('ai-cart')), 1600);
    await snap('ai-cart');
    await demo.click(L(dd('ai-checkout')));
    await demo.waitFor(L(dd('place-order')), SLOW);
    await demo.caption('这次换扫码支付（模拟），下单后直接进入订单跟踪');
    await demo.click(L(dd('pay-qr')), { after: 400 });
    await demo.click(L(dd('place-order')));
    await demo.waitFor(L(`${dd('pay-overlay')}[data-state="paying"]`), SLOW);
    await snap('qr-pay');
    await demo.waitFor(L(dd('pickup-card')), SLOW);
    await demo.highlight(L(dd('eta')), 1400);

    // ── 10 订单 · 再来一单 ──────────────────────────────────────────────
    await demo.chapter('订单 · 再来一单', '历史订单一键复购，自动按最新价格重建购物车', { kicker: 'Feature 10' });
    await demo.click(L(dd('back')));
    await demo.waitFor(L(dd('ai-close')), SLOW);
    await demo.click(L(dd('ai-close')));
    await demo.click(L(dd('tab-orders')));
    await demo.waitFor(L(dd('orders-tab-history')), SLOW);
    await demo.highlight(L(dd('orders-tab-active')), 1000);
    await demo.click(L(dd('orders-tab-history')));
    await demo.waitFor(L(dd(`order-card-${orderId}`)), SLOW);
    await demo.caption('「再来一单」：按最新价格重建购物车，麻辣香锅已是降价后的 ¥22（+ 大份 ¥6）', { sub: 'POST /orders/{id}/reorder → 返回新购物车 + 被跳过的菜（如已售罄）' });
    await demo.click(L(dd(`reorder-${orderId}`)));
    await demo.waitFor(L(dd('place-order')), SLOW);
    await demo.highlight(L(dd('checkout-total')), 1600);
    await snap('reorder');
    await demo.click(L(dd('back')));

    // ── 11 我的 · 校园卡钱包 ─────────────────────────────────────────────
    await demo.chapter('我的 · 校园卡钱包', '余额 · 充值 · 收藏 · 优惠券', { kicker: 'Feature 11' });
    await demo.click(L(dd('tab-me')));
    await demo.waitFor(L(dd('balance')), SLOW);
    await demo.highlight(L(dd('balance')), 1200);
    await demo.click(L(dd('topup')));
    await demo.click(L(dd('topup-50')), { after: 400 });
    await demo.click(L(dd('topup-confirm')));
    await demo.caption('充值写入钱包流水；刚才收藏的窗口也在这里', { sub: '余额变动与 wallet_txns 流水写在同一个事务里' });
    await demo.wait(1400);
    await demo.highlight(L(dd('balance')), 1400);
    await demo.scroll(320, { target: L(dd('balance')) });
    await demo.highlight(L(dd('fav-1')), 1400);
    await snap('me');

    // ── 12 经营分析 ─────────────────────────────────────────────────────
    await demo.chapter('经营分析', '营收 · 客单价 · 出餐时长 · 高峰时段', { kicker: 'Feature 12' });
    await demo.click(R(dd('nav-analytics')));
    await demo.waitFor(R(dd('analytics-kpis')), SLOW);
    await demo.caption('近 14 天的历史订单数据，用 SQL 聚合实时算出来', { sub: '营业额 · 有效订单 · 客单价 · 平均出餐 · 拒单 · 热销菜品' });
    await demo.highlight(R(dd('analytics-kpis')), 1600);
    await demo.highlight(R(dd('chart-hourly')), 1800);
    await snap('analytics');

    // ── 13 云原生运维 ───────────────────────────────────────────────────
    await demo.chapter('云原生 · 部署上线', 'Docker · Kubernetes · Helm · GitHub Actions', { kicker: 'Feature 13' });
    await demo.click(R(dd('nav-ops')));
    await demo.waitFor(R(dd('ops-page')), SLOW);
    await demo.caption('健康探针 /healthz /readyz · Prometheus /metrics · 优雅停机', { sub: 'slog 结构化日志 · 请求 ID 贯穿 · 限流 · OpenAPI 3 文档' });
    await demo.highlight(R(dd('ops-probes')), 1400);
    await demo.highlight(R(dd('ops-metrics')), 1600);
    await demo.caption('Dockerfile → K8s（HPA · Ingress）→ Helm → GitHub Actions', { sub: '配置都在 deploy/ 下并已本地校验；上云只需填入镜像仓库与集群凭据' });
    await demo.highlight(R(dd('ops-topology')), 2200);
    await snap('ops');
    await demo.clearCaption();

    await demo.finish({
      outro: {
        kicker: '食刻 CampusBite',
        title: '下课就能取到饭',
        subtitle: '云原生校园点餐平台 · Web 与移动端全栈开发 · 云端部署上线',
        lines: [
          'Go 1.26 · chi · pgx · PostgreSQL · Redis · WebSocket · Prometheus',
          'Expo SDK 58（iOS / Android / Web）· React 19 · Tailwind v4 · shadcn/ui',
          'Eino + Ollama qwen3:4b-instruct-8k · Docker · K8s · Helm · GitHub Actions',
        ],
      },
    });
  },
);
