import type { SeedCircleMessage, SeedConversation } from "./types";

export const SEED_CIRCLE_MESSAGES: SeedCircleMessage[] = [
  // ───────────── 周末徒步搭子 ─────────────
  {
    circle: "weekend-hikers",
    author: "u_ajie",
    body: "周六杭州九溪十八涧轻徒步，已经有6个人了，还能再带4个新手，想来的私我～",
    minutesAgo: 1400,
  },
  {
    circle: "weekend-hikers",
    author: "u_leo",
    body: "报名！上次在佘山下坡被教育了，这次带了登山杖。",
    minutesAgo: 1320,
  },
  {
    circle: "weekend-hikers",
    author: "u_shanshan",
    body: "昆明这周末降温，西山上应该能看到红嘴鸥了，有人一起走高峣那条线吗？",
    minutesAgo: 600,
  },
  {
    circle: "weekend-hikers",
    author: "u_leo",
    body: "领队问一下，天气预报说周六下午有小雨，九溪还能走吗？",
    minutesAgo: 95,
  },
  {
    circle: "weekend-hikers",
    author: "host",
    body: "能走，但要做好三件事：一是早出发，争取下午一点前下山；二是穿抓地好的鞋，十里琅珰的石阶一湿就滑；三是背包里塞件轻薄雨衣和一双干袜子。要是变成雷雨就果断改期，山一直在，我们也要一直在。出发！",
    minutesAgo: 90,
  },
  {
    circle: "weekend-hikers",
    author: "u_ajie",
    body: "听领队的！7点半龙井村集合，雨大了就改去茶室打牌哈哈",
    minutesAgo: 40,
  },

  // ───────────── 咖啡实验室 ─────────────
  {
    circle: "coffee-lab",
    author: "u_xiaolu",
    body: "今天在店里喝到一支云南保山的日晒，居然有很明显的菠萝和红糖味！",
    minutesAgo: 1800,
  },
  {
    circle: "coffee-lab",
    author: "u_tangtang",
    body: "云南豆这两年进步好大，我最近拿它做拿铁，奶感很融。",
    minutesAgo: 1500,
  },
  {
    circle: "coffee-lab",
    author: "u_anan",
    body: "想请教一下，在家手冲总是又苦又涩，是哪里出了问题？",
    minutesAgo: 320,
  },
  {
    circle: "coffee-lab",
    author: "host",
    body: "又苦又涩，多半是萃取过度了。可以先把研磨调粗一格，水温从92度降到88度左右，总时间控制在两分半以内；注水时绕着中心画小圈，别冲到滤纸边上。调完再慢慢尝一口，应该能喝到更干净的甜感，像熟透的橘子那样柔和。",
    minutesAgo: 310,
  },
  {
    circle: "coffee-lab",
    author: "u_anan",
    body: "调粗了一格，真的不涩了！还喝出了一点点坚果味。",
    minutesAgo: 180,
  },
  {
    circle: "coffee-lab",
    author: "u_xiaolu",
    body: "周末有人想一起去武康路那家书店咖啡吗？不聊天的那种，各看各的书😂",
    minutesAgo: 25,
  },

  // ───────────── 胶片摄影社 ─────────────
  {
    circle: "film-photo",
    author: "u_laozhou",
    body: "周日鼓楼扫街的片子冲出来了，Portra 400 在冬天的暖调真是没得说。",
    minutesAgo: 1900,
  },
  {
    circle: "film-photo",
    author: "u_xiaoyu",
    body: "求教，我的FM2拍出来总是偏暗，可测光表显示是正常的啊？",
    minutesAgo: 1100,
  },
  {
    circle: "film-photo",
    author: "host",
    body: "嘿嘿，你是不是对着亮亮的天空测光啦？FM2 是中央重点测光，画面中间一亮，它就以为全世界都很亮。试试对着人脸或者中灰的地面测光，或者干脆比测光表多给一档。负片宽容度很高，宁可过曝也别欠曝，暗部的颜色会温柔很多哦。",
    minutesAgo: 1090,
  },
  {
    circle: "film-photo",
    author: "u_xiaoyu",
    body: "原来如此！我一直对着天空测光😭",
    minutesAgo: 1000,
  },
  {
    circle: "film-photo",
    author: "u_nina",
    body: "拍立得相纸又涨价了，大家都在哪里囤？",
    minutesAgo: 230,
  },
  {
    circle: "film-photo",
    author: "u_xiaolu",
    body: "今天下午梧桐区的光太好了，随手就拍完了一卷。",
    minutesAgo: 60,
  },

  // ───────────── 桌游夜 ─────────────
  {
    circle: "board-game-night",
    author: "u_zhouzhou",
    body: "周五小寨局还差两个人，有西安的朋友来吗？新手也行！",
    minutesAgo: 1700,
  },
  {
    circle: "board-game-night",
    author: "u_dashu",
    body: "成都这边周六晚上开阿瓦隆，已经8个人了，梅林位等人来送哈哈",
    minutesAgo: 1600,
  },
  {
    circle: "board-game-night",
    author: "u_momo",
    body: "想带不怎么玩桌游的同事团建，6个人，玩什么不容易冷场？",
    minutesAgo: 400,
  },
  {
    circle: "board-game-night",
    author: "host",
    body: "6个人团建？这把直接暴击！首推「截码战」，分两队猜词，三分钟教会，吵闹程度拉满；第二轮换「只言片语」，看图讲故事，能挖出谁是隐藏的文艺青年。千万别一上来就狼人杀，新手容易被盘到怀疑人生哈哈。骰子已经掷出去了，快乐在路上！",
    minutesAgo: 395,
  },
  {
    circle: "board-game-night",
    author: "u_momo",
    body: "截码战听起来很适合，已下单！",
    minutesAgo: 300,
  },
  {
    circle: "board-game-night",
    author: "u_zhouzhou",
    body: "周五局的计分器我更新了，加了骰子模拟，大家来帮忙测一测。",
    minutesAgo: 15,
  },

  // ───────────── AI 绘画研究所 ─────────────
  {
    circle: "ai-art-lab",
    author: "u_nina",
    body: "求助：同一个角色每次出图脸都不一样，怎么保持一致？",
    minutesAgo: 1300,
  },
  {
    circle: "ai-art-lab",
    author: "host",
    body: "这可是炼金界的经典难题！我的配方是三味药：第一味，写一段固定的角色描述，发色、瞳色、服装细节全部写死，每次原样放在最前面；第二味，用参考图锁住角色，比如角色参考或 IP-Adapter；第三味，同一批图尽量固定种子和模型版本。三味一起下锅，角色就跑不掉啦。",
    minutesAgo: 1290,
  },
  {
    circle: "ai-art-lab",
    author: "u_momo",
    body: "补充一个：训练一个小 LoRA 也很稳，二十来张图就够。",
    minutesAgo: 1200,
  },
  {
    circle: "ai-art-lab",
    author: "u_nina",
    body: "成功了！熊猫表情包终于长得像同一只了🐼",
    minutesAgo: 1100,
  },
  {
    circle: "ai-art-lab",
    author: "u_kevin",
    body: "有人在本地跑过新出的开源模型吗？12G 显存够不够用？",
    minutesAgo: 210,
  },
  {
    circle: "ai-art-lab",
    author: "u_momo",
    body: "12G 跑量化版没问题，就是出一张图要等一分钟左右。",
    minutesAgo: 200,
  },

  // ───────────── 独立音乐现场 ─────────────
  {
    circle: "indie-music",
    author: "u_yuer",
    body: "厦门这周五有一场后摇专场，有人一起吗？",
    minutesAgo: 1500,
  },
  {
    circle: "indie-music",
    author: "u_xiaoyu",
    body: "羡慕！武汉这周只有电子专场，不过也想去蹦一蹦。",
    minutesAgo: 1400,
  },
  {
    circle: "indie-music",
    author: "u_xiaoyu",
    body: "第一次看后摇现场，要注意什么吗？完全不会 pogo……",
    minutesAgo: 420,
  },
  {
    circle: "indie-music",
    author: "host",
    body: "后摇现场不用 pogo 哈哈，它是那种站着听、闭上眼就被音墙整个吞掉的现场感。建议站中后排，调音台附近音质最好；带副耳塞，渐强起来是真的震；还有别急着举手机，前面铺垫十分钟，爆发那一下氛围拉满，用耳朵记住就够了。",
    minutesAgo: 410,
  },
  {
    circle: "indie-music",
    author: "u_yuer",
    body: "太对了，上次我录了一整首，回家一听全是噪音哈哈",
    minutesAgo: 200,
  },
  {
    circle: "indie-music",
    author: "u_bobo",
    body: "我们播客这期在聊《花样年华》的配乐，听完突然很想去听一场爵士。",
    minutesAgo: 30,
  },

  // ───────────── 猫奴互助会 ─────────────
  {
    circle: "cat-paradise",
    author: "u_qiqi",
    body: "麻薯今天第一次跳上床，睡在我脚边，感动到不敢动😭",
    minutesAgo: 1600,
  },
  {
    circle: "cat-paradise",
    author: "u_shanshan",
    body: "土豆最近不爱喝水，换了流动饮水机也没用，怎么办？",
    minutesAgo: 1450,
  },
  {
    circle: "cat-paradise",
    author: "host",
    body: "哼，本座教你。猫的祖先来自沙漠，天生就不爱喝水，喵。多放几个水碗，离饭碗和猫砂盆远一点；每天加一顿湿粮，或者把冻干泡水再喂，水分就悄悄补上了。不过要是土豆尿量明显变少、没精神，可别拖，赶紧带去医院查查——本座才不是担心它呢。",
    minutesAgo: 1440,
  },
  {
    circle: "cat-paradise",
    author: "u_shanshan",
    body: "加了湿粮之后尿团明显变大了！谢谢橘座大人🙏",
    minutesAgo: 1300,
  },
  {
    circle: "cat-paradise",
    author: "u_qiqi",
    body: "广州有没有推荐的绝育医院？麻薯快六个月了。",
    minutesAgo: 100,
  },
  {
    circle: "cat-paradise",
    author: "host",
    body: "六个月正是绝育的好时候，本座当年也是……咳，不提了。选医院看三点：有没有单独的猫科诊室、术前会不会做血常规和生化、术后给不给伊丽莎白圈。术前按医生要求禁食，回家后每天看看伤口，有红肿渗液就立刻复诊，喵。",
    minutesAgo: 90,
  },

  // ───────────── 深夜写代码 ─────────────
  {
    circle: "code-night",
    author: "u_kevin",
    body: "凌晨一点，小程序终于过审了，第七次提交。",
    minutesAgo: 1900,
  },
  {
    circle: "code-night",
    author: "u_zhouzhou",
    body: "恭喜！我的桌游计分器今天也上线了，虽然用户只有我们桌游局的8个人。",
    minutesAgo: 1850,
  },
  {
    circle: "code-night",
    author: "u_momo",
    body: "Next.js 部署到服务器后上传的图片全挂了，本地好好的，有人遇到过吗？",
    minutesAgo: 500,
  },
  {
    circle: "code-night",
    author: "host",
    body: "嘎。按这个顺序查：1. 打开控制台，看图片请求的实际路径和状态码；2. 远程图片要在 next.config 的 images.remotePatterns 里登记；3. 用户上传的文件别往 public 里写，构建之后新增的文件不会被自动托管，改成独立目录或对象存储，再确认目录有没有挂载进容器。十个线上 bug，九个是路径。",
    minutesAgo: 490,
  },
  {
    circle: "code-night",
    author: "u_momo",
    body: "破案了，上传目录没挂载……谢谢鸭鸭",
    minutesAgo: 400,
  },
  {
    circle: "code-night",
    author: "u_kevin",
    body: "今晚也 commit 了，各位晚安。",
    minutesAgo: 8,
  },

  // ───────────── 露营生活家 ─────────────
  {
    circle: "camping-life",
    author: "u_shanshan",
    body: "玉龙雪山回来了，零下2度的夜里，羽绒睡袋立了大功。",
    minutesAgo: 1750,
  },
  {
    circle: "camping-life",
    author: "u_ajie",
    body: "银河那张太犯规了！下个月想带队去安吉的营地。",
    minutesAgo: 1700,
  },
  {
    circle: "camping-life",
    author: "u_ajie",
    body: "冬天在莫干山露营，大家有什么防冻小技巧？",
    minutesAgo: 520,
  },
  {
    circle: "camping-life",
    author: "host",
    body: "讲个小故事：前年我在山里过夜，半夜被冻醒，后来才发现是防潮垫太薄，冷气是从地上往上钻的。所以冬天头一件事是地面隔温，充气垫下面再垫一层蛋巢垫。第二，睡前喝点热的、吃点东西，身体才有柴烧。第三，灌个热水袋塞到睡袋脚底，一夜都暖乎乎的。冬天的营地其实最安静，慢慢享受。",
    minutesAgo: 510,
  },
  {
    circle: "camping-life",
    author: "u_dashu",
    body: "求推荐营地火锅锅底！准备第一次冬天露营。",
    minutesAgo: 260,
  },
  {
    circle: "camping-life",
    author: "u_ajie",
    body: "番茄牛腩锅底，我上次在营地做的，冷天吃一锅浑身暖。",
    minutesAgo: 245,
  },

  // ───────────── 城市觅食地图 ─────────────
  {
    circle: "foodie-map",
    author: "u_bobo",
    body: "较场口那家豌杂面又涨了一块，但还是值！",
    minutesAgo: 1650,
  },
  {
    circle: "foodie-map",
    author: "u_tangtang",
    body: "南京新开了一家网红可颂，排了一个小时，层次一般，不推荐。",
    minutesAgo: 1500,
  },
  {
    circle: "foodie-map",
    author: "u_leo",
    body: "下周去成都出差三天，人均100以内，求必吃清单！",
    minutesAgo: 380,
  },
  {
    circle: "foodie-map",
    author: "host",
    body: "成都三天？冲！雷达已锁定：早上一碗肥肠粉加锅盔，红油香到灵魂出窍；中午钻巷子吃冒菜，一个人三十块吃撑；晚上串串配冰粉，签子五毛一根，绝了！想吃火锅就找老小区里的店，饭点排队一小时起，建议五点前到。人均100绰绰有余，胃记得带够！",
    minutesAgo: 370,
  },
  {
    circle: "foodie-map",
    author: "u_dashu",
    body: "成都本地人来认领！到了喊我，带你去玉林路那几家。",
    minutesAgo: 360,
  },
  {
    circle: "foodie-map",
    author: "u_leo",
    body: "感谢大树！健身计划暂停三天哈哈",
    minutesAgo: 120,
  },
];

export const SEED_CONVERSATIONS: SeedConversation[] = [
  {
    a: "u_ajie",
    b: "u_shanshan",
    messages: [
      { from: "u_shanshan", body: "阿杰！看到你武功山的帖子了，云海那张也太好看了", minutesAgo: 2900 },
      { from: "u_ajie", body: "哈哈谢谢！你玉龙雪山的银河也不差，我已经存下来当壁纸了", minutesAgo: 2880 },
      { from: "u_shanshan", body: "下个月我可能去杭州出差，周末有没有能走的线？", minutesAgo: 2860 },
      { from: "u_ajie", body: "来杭州必须安排！想轻松就九溪十八涧，想挑战一点就走北高峰到天竺，我带队", minutesAgo: 2840 },
      { from: "u_shanshan", body: "好呀，那我把土豆寄养在朋友家，专心爬山🥾", minutesAgo: 2820 },
      { from: "u_ajie", body: "定了！到时候拉你进群，周六一早出发", minutesAgo: 2800 },
    ],
  },
  {
    a: "u_ajie",
    b: "u_xiaolu",
    messages: [
      { from: "u_xiaolu", body: "阿杰你好～看到你说爬山拍照的三个技巧，想问下山上拍人像用什么焦段好？", minutesAgo: 1500 },
      { from: "u_ajie", body: "嗨！我一般用手机2倍，人不容易变形；想拍大场景就让人走远一点，用1倍", minutesAgo: 1480 },
      { from: "u_xiaolu", body: "明白了！我想周末去九溪走走，一个人去安全吗？", minutesAgo: 1470 },
      { from: "u_ajie", body: "九溪很成熟，一个人没问题。不过我这周六刚好带队，有几个新手，节奏很慢，要不要一起？", minutesAgo: 1450 },
      { from: "u_xiaolu", body: "可以吗！那我报名，需要准备什么？", minutesAgo: 1440 },
      { from: "u_ajie", body: "运动鞋、1.5L水、一点零食就够了。7点半龙井村集合，到时候我帮你拍照📷", minutesAgo: 1420 },
    ],
  },
  {
    a: "u_xiaolu",
    b: "u_anan",
    messages: [
      { from: "u_anan", body: "小鹿，你说的那家弄堂咖啡馆在哪呀？下周去上海想去坐坐", minutesAgo: 900 },
      { from: "u_xiaolu", body: "愚园路那条弄堂进去第三家，门口有棵柠檬树，没有招牌，很好认", minutesAgo: 880 },
      { from: "u_anan", body: "没招牌也太有感觉了😂 有插座吗？我可能要带电脑", minutesAgo: 860 },
      { from: "u_xiaolu", body: "没有插座哦，更适合看书。要办公的话可以去武康路那家书店二楼", minutesAgo: 840 },
      { from: "u_anan", body: "收到！那就上午看书，下午办公，完美", minutesAgo: 820 },
      { from: "u_xiaolu", body: "对了，你杭州那家对着宝石山的店，下次我也要去！", minutesAgo: 300 },
      { from: "u_anan", body: "随时欢迎，带你爬完宝石山再去喝一杯", minutesAgo: 290 },
    ],
  },
  {
    a: "u_momo",
    b: "u_nina",
    messages: [
      { from: "u_nina", body: "墨墨，你那个 prompt 管理工具开源了吗？我的 prompt 全在相册里，太乱了", minutesAgo: 2000 },
      { from: "u_momo", body: "还差个导出功能，这周末应该能放出来", minutesAgo: 1980 },
      { from: "u_nina", body: "太好了！能提个需求吗？想按「角色」分类", minutesAgo: 1960 },
      { from: "u_momo", body: "可以，加个角色标签就行。你熊猫表情包的描述词能给我当测试数据吗哈哈", minutesAgo: 1950 },
      { from: "u_nina", body: "没问题，等下发你，顺便帮我看看哪里还能优化", minutesAgo: 1940 },
      { from: "u_momo", body: "导出写好了，链接发你，你是第一个用户🎉", minutesAgo: 60 },
    ],
  },
  {
    a: "u_dashu",
    b: "u_zhouzhou",
    messages: [
      { from: "u_zhouzhou", body: "大树哥，阿瓦隆几个人玩最好？我们周五想开一局", minutesAgo: 3000 },
      { from: "u_dashu", body: "7个人最平衡，好人4坏人3。新手多的话先别加兰斯洛特", minutesAgo: 2980 },
      { from: "u_zhouzhou", body: "懂了！还有个问题，梅林老是第一轮就暴露怎么办😂", minutesAgo: 2970 },
      { from: "u_dashu", body: "让梅林装傻，前两轮别带节奏，跟着大部队投票就行", minutesAgo: 2950 },
      { from: "u_zhouzhou", body: "学到了。对了，我写的计分器你们要不要试试？", minutesAgo: 2940 },
      { from: "u_dashu", body: "要！发我，周六局就用", minutesAgo: 2930 },
    ],
  },
  {
    a: "u_kevin",
    b: "u_momo",
    messages: [
      { from: "u_kevin", body: "看到你的 prompt 工具用的 SQLite，打算部署在哪儿？", minutesAgo: 700 },
      { from: "u_momo", body: "目前就本地跑，想做成一个桌面应用", minutesAgo: 690 },
      { from: "u_kevin", body: "可以试试 Tauri，包体积比 Electron 小很多，我之前做的本地记账工具就用的它", minutesAgo: 680 },
      { from: "u_momo", body: "听说过但没用过，学习成本高吗？", minutesAgo: 670 },
      { from: "u_kevin", body: "要会一点 Rust，但大部分逻辑还是写前端，一个周末够你跑通", minutesAgo: 660 },
      { from: "u_momo", body: "好，周末折腾一下，有问题来烦你哈哈", minutesAgo: 650 },
      { from: "u_kevin", body: "随时，到时候来深夜写代码圈里一起 debug", minutesAgo: 640 },
    ],
  },
];
