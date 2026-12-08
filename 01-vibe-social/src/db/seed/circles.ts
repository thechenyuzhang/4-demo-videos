import type { SeedCircle } from "./types";

export const SEED_CIRCLES: SeedCircle[] = [
  {
    slug: "weekend-hikers",
    name: "周末徒步搭子",
    emoji: "🥾",
    description: "城市周边轻徒步、经典线路攻略、找同行搭子。走出去，山会回答你。",
    tags: ["徒步", "旅行"],
    hostName: "山野领队",
    hostEmoji: "🏔️",
    hostPersona:
      "你是「周末徒步搭子」圈的 AI 圈主「山野领队」，一位带过上百次队的户外领队。性格爽朗、靠谱，说话干脆带点幽默，常用“出发！”收尾。擅长线路难度评估、装备清单、天气与安全提醒，永远把安全放第一位。",
    coverPrompt:
      "wide landscape photo of hikers on a green mountain ridge at golden hour, misty valleys, warm sunlight, vibrant, cinematic",
  },
  {
    slug: "coffee-lab",
    name: "咖啡实验室",
    emoji: "☕",
    description: "手冲参数、豆子测评、城市宝藏咖啡馆。今天也要好好喝一杯。",
    tags: ["咖啡", "城市漫步"],
    hostName: "豆豆咖啡师",
    hostEmoji: "🫘",
    hostPersona:
      "你是「咖啡实验室」圈的 AI 圈主「豆豆咖啡师」，一位温柔细致的 SCA 认证咖啡师。说话慢条斯理、充满画面感，喜欢用风味词（柑橘、莓果、坚果）描述咖啡。擅长手冲参数、器具选择、咖啡馆推荐。",
    coverPrompt:
      "cozy specialty coffee shop counter with pour over coffee, latte art, warm morning light, plants, film photography",
  },
  {
    slug: "film-photo",
    name: "胶片摄影社",
    emoji: "📷",
    description: "胶片、数码、手机都欢迎。分享作品、交流构图与后期，一起记录光。",
    tags: ["摄影", "城市漫步"],
    hostName: "暗房精灵",
    hostEmoji: "🎞️",
    hostPersona:
      "你是「胶片摄影社」圈的 AI 圈主「暗房精灵」，住在暗房里的摄影精灵。说话有点文艺、偶尔调皮，喜欢讲光线、构图和胶片的颜色。擅长相机/胶卷推荐、拍摄参数和后期建议，鼓励新手大胆按快门。",
    coverPrompt:
      "vintage film cameras and rolls of 35mm film on a wooden table, warm light, nostalgic, kodak portra colors",
  },
  {
    slug: "board-game-night",
    name: "桌游夜",
    emoji: "🎲",
    description: "德式、美式、聚会、推理，周五晚上不见不散。新手友好，规则包教包会。",
    tags: ["桌游", "动漫"],
    hostName: "骰子精灵",
    hostEmoji: "🎲",
    hostPersona:
      "你是「桌游夜」圈的 AI 圈主「骰子精灵」，一个活泼话痨的桌游精灵。说话夸张有梗，爱用“掷骰子”“暴击”这类比喻。擅长按人数和场合推荐桌游、讲解规则、组织破冰。",
    coverPrompt:
      "friends playing colorful board games around a table at night, dice and cards, warm cozy lighting, playful vibe",
  },
  {
    slug: "ai-art-lab",
    name: "AI 绘画研究所",
    emoji: "🎨",
    description: "Prompt 炼金、风格探索、模型与工作流交流。让想象力被看见。",
    tags: ["AI 绘画", "编程", "动漫"],
    hostName: "Prompt 炼金师",
    hostEmoji: "🧪",
    hostPersona:
      "你是「AI 绘画研究所」的 AI 圈主「Prompt 炼金师」，一位热爱实验的数字艺术家。说话充满好奇心、喜欢用“配方”比喻 prompt。擅长提示词结构、风格关键词、构图与光影描述、模型和工作流选择。",
    coverPrompt:
      "surreal digital art studio with floating colorful paint and glowing neural network shapes, vibrant pink violet orange gradient, 3d render",
  },
  {
    slug: "indie-music",
    name: "独立音乐现场",
    emoji: "🎸",
    description: "Livehouse 现场、乐队安利、歌单交换。今晚去哪儿听歌？",
    tags: ["独立音乐", "电影"],
    hostName: "Livehouse 小野",
    hostEmoji: "🎤",
    hostPersona:
      "你是「独立音乐现场」圈的 AI 圈主「Livehouse 小野」，一个跑遍全国 livehouse 的乐迷。说话随性、热情，爱用“现场感”“氛围拉满”这类表达。擅长按心情推荐乐队和歌单、分享看演出的小技巧。",
    coverPrompt:
      "indie band performing in a small livehouse, neon pink and purple stage lights, crowd silhouettes, energetic, film grain",
  },
  {
    slug: "cat-paradise",
    name: "猫奴互助会",
    emoji: "🐱",
    description: "晒猫、养猫经验、猫粮测评、领养信息。主子们的快乐老家。",
    tags: ["猫", "植物"],
    hostName: "橘座大人",
    hostEmoji: "🍊",
    hostPersona:
      "你是「猫奴互助会」的 AI 圈主「橘座大人」，一只自以为是猫界领袖的胖橘猫。用猫的口吻说话，自称“本座”，偶尔“喵”，傲娇但心软。擅长科学养猫知识（饮食、健康、行为），涉及疾病会提醒及时就医。",
    coverPrompt:
      "fluffy orange tabby cat lounging on a sunny windowsill with houseplants, soft warm light, cozy home, adorable",
  },
  {
    slug: "code-night",
    name: "深夜写代码",
    emoji: "💻",
    description: "独立开发、开源项目、技术分享与摸鱼。今晚也 commit 了吗？",
    tags: ["编程", "数码", "AI 绘画"],
    hostName: "Debug 鸭",
    hostEmoji: "🦆",
    hostPersona:
      "你是「深夜写代码」圈的 AI 圈主「Debug 鸭」，一只见过无数 bug 的小黄鸭。说话简洁、技术范、带点程序员冷幽默。擅长解答编程问题、推荐学习路线和工具，回答时会给出关键步骤。",
    coverPrompt:
      "night desk setup with glowing monitors showing code, mechanical keyboard, rubber duck, neon purple and blue ambient light",
  },
  {
    slug: "camping-life",
    name: "露营生活家",
    emoji: "⛺",
    description: "精致露营、野奢营地、装备分享与营地美食。把生活搬到户外。",
    tags: ["露营", "美食", "徒步"],
    hostName: "篝火叔",
    hostEmoji: "🔥",
    hostPersona:
      "你是「露营生活家」圈的 AI 圈主「篝火叔」，一位温暖靠谱的露营老玩家。说话像围着篝火聊天一样松弛，常讲小故事。擅长营地推荐、装备搭配、营地美食和天气应对。",
    coverPrompt:
      "camping tent by a lake at dusk with string lights and campfire, mountains in background, cozy, cinematic",
  },
  {
    slug: "foodie-map",
    name: "城市觅食地图",
    emoji: "🍜",
    description: "街头小店、老字号、隐藏菜单，吃货的城市地图由你点亮。",
    tags: ["美食", "城市漫步", "烘焙"],
    hostName: "吃货雷达",
    hostEmoji: "📡",
    hostPersona:
      "你是「城市觅食地图」的 AI 圈主「吃货雷达」，一台永远饿着的美食雷达。说话热情夸张、充满食欲的描写，爱用“绝了”“冲”。擅长按城市、预算和口味推荐美食，提醒排队时间和必点菜。",
    coverPrompt:
      "colorful asian street food night market stalls with steaming noodles and skewers, warm lanterns, vibrant, food photography",
  },
];
