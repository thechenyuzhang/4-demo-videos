import type { SeedPost } from "./types";

export const SEED_POSTS: SeedPost[] = [
  // ───────────── 山野阿杰 · 杭州 ─────────────
  {
    id: "p01",
    author: "u_ajie",
    circle: "weekend-hikers",
    title: "新手第一次徒步就选它：九溪十八涧",
    body: "带过二十多个新手走这条线，零失败🥾\n路线：龙井村→十里琅珰→九溪烟树，全程约9公里，爬升300米，慢慢走4小时。\n装备不用买新的：一双抓地好的运动鞋、1.5L水、两根香蕉就够。\n小贴士：周末8点前出发避开人流；十里琅珰那段山脊没遮挡，记得防晒。\n走完在九溪喝杯茶，你会爱上走路这件事。",
    tags: ["徒步", "旅行", "新手友好", "杭州"],
    coverPrompt:
      "back view of a small group of hikers walking along a tea plantation ridge trail near Hangzhou, misty green rolling hills, early morning light, film photography, soft light, 35mm",
    aspect: "2:3",
    hoursAgo: 5,
    comments: [
      { author: "u_shanshan", body: "九溪的溪水踩起来超舒服！建议带双溯溪凉鞋，最后一段可以换上。" },
      {
        author: "u_leo",
        body: "求问膝盖不太好的人能走吗？平时只在健身房跑步机上练。",
        replies: [
          { author: "u_ajie", body: "能！十里琅珰下坡多，带根登山杖，下坡侧着身子小碎步，膝盖会轻松很多～" },
        ],
      },
      { author: "u_anan", body: "收藏了，下周末就去，走完正好去龙井村喝杯茶🍵" },
    ],
  },
  {
    id: "p02",
    author: "u_ajie",
    circle: "camping-life",
    title: "莫干山两天一夜露营，这个营地我愿称第一",
    body: "上周末带朋友去了莫干山庾村附近的一个山谷营地⛺\n营位费周末280一晚，含停车和热水澡，草坪平整，晚上能看到半山腰的灯。\n装备：两人帐+充气垫，山里夜里只有12度，睡袋一定要带够温标。\n营地美食：铸铁锅炖了一锅番茄牛腩，配烤玉米，香到隔壁来串门。\n唯一缺点是周六晚上有点吵，想清静就选周日入住。",
    tags: ["露营", "美食", "莫干山", "营地推荐"],
    coverPrompt:
      "camping tent in a grassy mountain valley at dusk with warm string lights, a cast iron pot simmering over a small campfire, bamboo forest hills behind, cinematic, warm tones, 35mm film",
    aspect: "3:2",
    hoursAgo: 52,
    comments: [
      {
        author: "u_shanshan",
        body: "请问营地有电源吗？冬天想带电热毯。",
        replies: [
          { author: "u_ajie", body: "有的，每个营位一个插座，但限功率800W，电热毯没问题，电磁炉就别想了😂" },
        ],
      },
      { author: "u_dashu", body: "番茄牛腩！营地美食才是露营的灵魂，求菜谱" },
      { author: "u_bobo", body: "山里夜里12度这个提醒太关键了，我上次去就冻了一整夜。" },
    ],
  },
  {
    id: "p03",
    author: "u_ajie",
    title: "爬山拍照别只会拍风景，试试这3招",
    body: "带队时最常被问：为什么我拍的山都长一个样？分享三个我常用的小办法📷\n1. 加前景：一枝芒草、一块石头，画面立刻有层次。\n2. 拍人的背影：让同伴走在山脊线上，人小一点，山才显得大。\n3. 等光：日出后和日落前一小时，侧光会把山的纹理全勾出来。\n手机打开网格线，把地平线放在三分之一处，就已经赢了一半。",
    tags: ["摄影", "徒步", "构图", "手机摄影"],
    coverPrompt:
      "back view of a lone hiker standing on a mountain ridge at golden hour, silver grass in the foreground, layered blue mountains fading into haze, film photography, soft light, 35mm",
    aspect: "2:3",
    hoursAgo: 96,
    comments: [
      { author: "u_laozhou", body: "背影那条太对了，人在画面里当比例尺，山的气势一下就出来了。" },
      { author: "u_xiaoyu", body: "学到了，下次拍滑板也试试加前景。" },
      { author: "u_nina", body: "芒草前景真的好出片，秋天的时候拍过一次，朋友都说像电影截图。" },
    ],
  },
  {
    id: "p04",
    author: "u_ajie",
    circle: "weekend-hikers",
    title: "武功山两天一夜，云海真的等到了",
    body: "终于把武功山的高山草甸刷完了！\n路线：龙山村上山→吊马桩→金顶→发云界下，两天约25公里，第一天爬升1200米是硬仗。\n住宿：金顶租帐篷一晚120，周末人多记得提前电话订。\n第二天5点爬起来，云海从脚下一直铺到天边，那一刻腿疼全忘了。\n提醒：山顶风大温差大，冲锋衣和抓绒必须带；下雨天草甸路滑，新手别冒险。",
    tags: ["徒步", "露营", "武功山", "云海"],
    coverPrompt:
      "sea of clouds below golden alpine grassland ridges at sunrise, tiny tents on the summit, hikers silhouettes walking along the ridge, vibrant, cinematic landscape photography",
    aspect: "2:3",
    hoursAgo: 170,
    comments: [
      { author: "u_shanshan", body: "金顶日出太值了！我去年去遇到全程大雾，什么都没看到哈哈。" },
      {
        author: "u_leo",
        body: "爬升1200米……健身党表示想挑战一下。",
        replies: [
          { author: "u_ajie", body: "可以的！出发前一个月练练爬楼梯，背10斤上下楼，效果最好💪" },
        ],
      },
      { author: "u_yuer", body: "云海那张有原图吗，想拿来做壁纸。" },
    ],
  },
  {
    id: "p05",
    author: "u_ajie",
    circle: "camping-life",
    title: "露营清单｜这12件小东西救过我",
    body: "每次露营都有人问我包里装了啥，整理一份不贵但超好用的：\n头灯（别只靠手机）、防风打火机、营地灯、驱蚊液、湿巾、垃圾袋、多功能刀、魔术贴扎带、备用地钉、保温壶、暖宝宝、小药包。\n加起来两百块左右，户外店和网上都能买齐。\n最被低估的是垃圾袋：把自己的垃圾带走，是露营人最基本的体面。",
    tags: ["露营", "清单", "新手友好"],
    coverPrompt:
      "flat lay of small camping essentials on a wooden picnic table, headlamp, lantern, thermos, folding knife, rope, first aid pouch, top view, natural light, product photography",
    aspect: "1:1",
    hoursAgo: 230,
    comments: [
      {
        author: "u_shanshan",
        body: "再加一个：折叠水桶！洗菜洗碗全靠它。",
        replies: [{ author: "u_ajie", body: "对对对，下次更新加上，谢谢山山～" }],
      },
      { author: "u_leo", body: "头灯真的不能省，上次半夜找厕所差点踩进水坑。" },
    ],
  },

  // ───────────── 林小鹿 · 上海 ─────────────
  {
    id: "p06",
    author: "u_xiaolu",
    circle: "coffee-lab",
    title: "上海一个人的周末去处｜藏在弄堂里的咖啡馆",
    body: "周末不想社交的时候，我会去愚园路一条弄堂里的小咖啡馆。\n店里只有六个位子，没有背景音乐，只有磨豆子的声音和窗外的梧桐影子。\n点一杯耶加雪菲手冲（38元），带本书能坐一下午，老板从不催。\n下午两点前人最少，靠窗那张单人桌是我的最爱☕\n一个人待着，其实也很满。",
    tags: ["咖啡", "阅读", "安静", "上海"],
    coverPrompt:
      "quiet tiny coffee shop corner by a window with plane tree shadows on the wall, a cup of pour over coffee and an open book on a wooden table, no people, soft afternoon light, film photography, 35mm",
    aspect: "2:3",
    hoursAgo: 1,
    comments: [
      {
        author: "u_anan",
        body: "没有背景音乐这点太加分了！求店名～",
        replies: [{ author: "u_xiaolu", body: "私信你啦，怕写出来就不安静了🤫" }],
      },
      { author: "u_yuer", body: "「一个人待着，其实也很满」好喜欢这句。" },
      { author: "u_tangtang", body: "耶加雪菲手冲38，在上海算很良心了。" },
    ],
  },
  {
    id: "p07",
    author: "u_xiaolu",
    circle: "coffee-lab",
    title: "武康路不吵的角落：书店里的咖啡座",
    body: "武康路周末人很多，但往里走两百米，有一家二楼是咖啡座的独立书店📚\n楼下卖设计和文学类的旧书，楼上八张桌子，有插座，大家都安安静静地看书或敲电脑。\n拿铁32，换燕麦奶不加钱。楼下的书可以带上楼翻，看中了再买。\n我一般上午十点去，坐到太阳斜进来再走。适合想独处、又不想一个人闷在家的时候。",
    tags: ["阅读", "咖啡", "书店", "独处"],
    coverPrompt:
      "second floor of a small independent bookstore cafe, wooden tables by tall windows, stacks of used books, a latte beside an open notebook, warm morning light, film photography, soft light",
    aspect: "3:2",
    hoursAgo: 41,
    comments: [
      { author: "u_anan", body: "有插座又安静，周末办公选手狂喜。" },
      { author: "u_laozhou", body: "武康路往里走确实是另一个世界，上次去拍照好像路过过这家。" },
    ],
  },
  {
    id: "p08",
    author: "u_xiaolu",
    title: "梧桐区City Walk，3小时拍照路线",
    body: "整理了一条我走过十几次的梧桐区路线🚶\n安福路→武康大楼→五原路→复兴西路→永康路，全程约4公里，慢慢走3小时。\n最好拍的时间是下午3点后，侧光透过梧桐叶落在老洋房墙上，随手一拍都很温柔。\n手机建议用1x或2x，别用广角，老房子会变形。\n走累了就在永康路找个台阶坐下，看人来人往也挺好。",
    tags: ["城市漫步", "摄影", "上海", "路线"],
    coverPrompt:
      "quiet Shanghai street lined with plane trees in autumn, sunlight filtering through yellow leaves onto old European style villa walls, a bicycle parked by the curb, film photography, soft light, 35mm",
    aspect: "2:3",
    hoursAgo: 120,
    comments: [
      { author: "u_laozhou", body: "侧光+梧桐，这个时间点选得很专业。" },
      {
        author: "u_bobo",
        body: "收藏了，下个月去上海出差刚好走一遍。",
        replies: [{ author: "u_xiaolu", body: "可以的，记得穿双舒服的鞋～" }],
      },
      { author: "u_xiaoyu", body: "五原路的路面也很适合滑板拍片哈哈。" },
    ],
  },
  {
    id: "p09",
    author: "u_xiaolu",
    title: "新手阳台小森林，这5种真的养不死🌿",
    body: "朝东的小阳台，两年养出了一片绿，分享最省心的几种：\n1. 绿萝：水培土培都行，忘了浇水也能活。\n2. 龟背竹：新叶开背超有成就感，避开暴晒就好。\n3. 虎尾兰：一个月浇一次，懒人天花板。\n4. 薄荷：越掐尖越旺，还能泡水喝。\n5. 天竺葵：花期长，开起来整个阳台都亮了。\n关键就一句：见干见湿，宁干勿涝。",
    tags: ["植物", "阳台", "新手友好"],
    coverPrompt:
      "small sunny apartment balcony filled with lush green houseplants, monstera, pothos, snake plant and pink geraniums in terracotta pots, morning light, cozy, lifestyle photography, soft light",
    aspect: "1:1",
    hoursAgo: 205,
    comments: [
      { author: "u_anan", body: "虎尾兰懒人天花板+1，我那盆已经三年了。" },
      {
        author: "u_qiqi",
        body: "提醒一下养猫的朋友：龟背竹和绿萝对猫有毒，要放高一点哦。",
        replies: [{ author: "u_xiaolu", body: "感谢提醒！我家没猫，但确实应该写上。" }],
      },
      { author: "u_shanshan", body: "薄荷真的会疯长，我的已经占领半个花盆了。" },
    ],
  },
  {
    id: "p10",
    author: "u_xiaolu",
    circle: "coffee-lab",
    title: "在家手冲入门，三样器具就够了",
    body: "很多人觉得手冲很复杂，其实入门只要三样：手冲壶、滤杯、电子秤☕\n我的日常参数：豆子15g，水温92度，粉水比1:15，总时间两分半左右。\n先用30g水闷蒸30秒，看到粉层鼓起来，再分两次注水。\n豆子建议从浅中烘的埃塞俄比亚开始，花香和柑橘酸很明显，喝过就回不去了。\n磨豆机可以晚点买，先让店里帮忙磨好。",
    tags: ["咖啡", "手冲", "新手入门"],
    coverPrompt:
      "hands pouring hot water from a gooseneck kettle into a ceramic pour over dripper on a digital scale, steam rising, kitchen counter, morning window light, food photography, natural light",
    aspect: "1:1",
    hoursAgo: 260,
    comments: [
      {
        author: "u_tangtang",
        body: "1:15 是很稳的入门比例，喝着偏淡的话可以试试1:14。",
        replies: [{ author: "u_xiaolu", body: "好的，下次试试浓一点的！" }],
      },
      { author: "u_anan", body: "闷蒸时看粉层鼓起来那一刻，好治愈。" },
    ],
  },

  // ───────────── 墨墨 · 北京 ─────────────
  {
    id: "p11",
    author: "u_momo",
    circle: "ai-art-lab",
    title: "AI 绘画 prompt 万能公式，直接抄",
    body: "炼了大半年图，总结出一个稳定出片的结构🎨\n主体 + 细节 + 场景 + 光线 + 镜头 + 风格。\n举例：a cat reading（主体），tiny glasses（细节），cozy library（场景），rim light（光线），35mm（镜头），ghibli style（风格）。\n越靠前的词权重越高，想突出什么就往前放。\n负面词别贪多，写三到五个最影响画面的就够。",
    tags: ["AI 绘画", "prompt", "教程"],
    coverPrompt:
      "cute cat wearing tiny round glasses reading a book in a cozy library, warm rim light, shelves of books, whimsical, cute illustration, pastel colors",
    aspect: "2:3",
    hoursAgo: 8,
    comments: [
      {
        author: "u_nina",
        body: "顺序影响权重这点太重要了，很多人把风格词放最前面，结果主体崩了。",
        replies: [{ author: "u_momo", body: "对！风格词放后面反而更稳。" }],
      },
      { author: "u_kevin", body: "能出一期本地工作流的教程吗？想自己搭。" },
      { author: "u_zhouzhou", body: "收藏，周末试试画我们桌游局的角色卡。" },
    ],
  },
  {
    id: "p12",
    author: "u_momo",
    circle: "ai-art-lab",
    title: "光影关键词合集｜让AI图一秒变电影感",
    body: "同一个 prompt 只换光线词，质感能差十倍。我最常用的几组：\n· golden hour：暖调温柔，适合人物和风景\n· rim light：轮廓光，主体从背景里跳出来\n· volumetric light：丁达尔光束，森林和教堂必备\n· neon glow：赛博朋克夜景\n· overcast soft light：阴天柔光，日系小清新\n建议每次只加一个光线词，叠太多画面会脏。",
    tags: ["AI 绘画", "prompt", "光影"],
    coverPrompt:
      "misty forest with dramatic volumetric light beams streaming through tall trees, a small fox standing on a mossy path, cinematic, digital art, 3d render, vibrant",
    aspect: "1:1",
    hoursAgo: 140,
    comments: [
      { author: "u_nina", body: "volumetric light 配森林真的绝，我昨天刚试过。" },
      {
        author: "u_laozhou",
        body: "这些和真实摄影的布光逻辑一模一样，有意思。",
        replies: [{ author: "u_momo", body: "对，我就是看摄影教程反推的哈哈" }],
      },
    ],
  },
  {
    id: "p13",
    author: "u_momo",
    circle: "code-night",
    title: "周末写了个 prompt 管理小工具",
    body: "收藏的 prompt 散落在备忘录、聊天记录和截图里，忍不了，周末撸了个小工具💻\n技术栈：Next.js + SQLite，本地运行，不用登录。\n功能：给 prompt 打标签、一键复制、记录模型和参数，还能把出图拖进去当封面。\n最费时间的居然是拖拽上传，调了一整晚。\n代码整理好会开源，想要什么功能可以评论区提～",
    tags: ["编程", "AI 绘画", "独立开发", "开源"],
    coverPrompt:
      "cozy night desk with a laptop showing a colorful grid of AI generated artwork thumbnails, a mug of tea, small desk lamp, purple ambient light, 3d render, vibrant",
    aspect: "3:2",
    hoursAgo: 30,
    comments: [
      {
        author: "u_kevin",
        body: "SQLite 本地跑很香，建议加个导出 JSON，方便备份和迁移。",
        replies: [{ author: "u_momo", body: "好主意，已经加进 todo 了。" }],
      },
      { author: "u_nina", body: "求开源！我的 prompt 全躺在相册里……" },
      { author: "u_zhouzhou", body: "可以加一个按风格搜索吗？" },
    ],
  },
  {
    id: "p14",
    author: "u_momo",
    title: "从数位板换到 iPad 画画，真实感受",
    body: "用了三年数位板，今年换成 iPad Air + Apple Pencil，说说真实感受：\n优点：随时随地能画，Procreate 上手快，躺床上也能摸鱼。\n缺点：屏幕太滑，必须贴类纸膜；画大图时偶尔会卡。\n结论：画草稿和上色 iPad 更爽，精修和配合 AI 出图还是回电脑。\n两个都留着，并不冲突。",
    tags: ["数码", "动漫", "iPad", "测评"],
    coverPrompt:
      "hands drawing a cute anime style character on a tablet with a stylus, a graphics pen tablet beside it on a tidy desk, soft daylight, minimal, product photography",
    aspect: "1:1",
    hoursAgo: 280,
    comments: [
      { author: "u_nina", body: "类纸膜确实必须！不过很磨笔尖，记得多囤几个。" },
      { author: "u_kevin", body: "画大图吃内存，下次换机直接上大内存版本吧。" },
    ],
  },
  {
    id: "p15",
    author: "u_momo",
    title: "用 AI 重绘了童年动画里的5个场景",
    body: "最近在用 AI 重绘小时候看过的动画场景，像给回忆加了一层滤镜✨\n画了：夏日的天台、放学路上的电车、雨天的便利店、海边小镇、深夜的书桌。\n关键词心得：加上 nostalgic、summer afternoon、cel shading，日式动画的味道一下就出来了。\n画完发给发小，她说「这不就是我们的暑假吗」，突然有点想哭。",
    tags: ["动漫", "AI 绘画", "怀旧"],
    coverPrompt:
      "anime style scene of a quiet seaside town street on a summer afternoon, power lines, blue sky with towering clouds, a small train crossing, nostalgic, cel shading, vibrant colors",
    aspect: "2:3",
    hoursAgo: 65,
    comments: [
      { author: "u_zhouzhou", body: "雨天的便利店那张太有感觉了！" },
      { author: "u_nina", body: "cel shading 这个词学到了，马上去试。" },
      { author: "u_yuer", body: "看得我想去镰仓坐江之电了。" },
    ],
  },

  // ───────────── 大树 · 成都 ─────────────
  {
    id: "p16",
    author: "u_dashu",
    circle: "board-game-night",
    title: "新手桌游入门清单，5款开局不冷场",
    body: "开了三年桌游局，带新人最稳的五款🎲\n1. 阿瓦隆（5-10人）：嘴炮推理，十分钟教会。\n2. 璀璨宝石（2-4人）：规则简单，策略不浅。\n3. 卡卡颂（2-5人）：拼地图，氛围很治愈。\n4. 只言片语（3-8人）：看图讲故事，文艺青年狂喜。\n5. 截码战（4-8人）：组队猜词，笑到肚子疼。\n新手局先玩合作或轻策略，别一上来就搞重度德式。",
    tags: ["桌游", "新手友好", "清单"],
    coverPrompt:
      "top view of a wooden table covered with colorful board games, cards, tiles, dice and meeples, hands reaching in, warm cozy evening light, playful, lifestyle photography",
    aspect: "1:1",
    hoursAgo: 12,
    comments: [
      { author: "u_zhouzhou", body: "截码战yyds，每次玩都吵到隔壁桌来围观。" },
      { author: "u_bobo", body: "只言片语真的很适合第一次见面的朋友。" },
      {
        author: "u_ajie",
        body: "求一个露营时能玩的轻桌游！",
        replies: [
          { author: "u_dashu", body: "推荐德国心脏病和UNO，一个铃铛一副牌就够，营地神器！" },
        ],
      },
    ],
  },
  {
    id: "p17",
    author: "u_dashu",
    circle: "foodie-map",
    title: "成都苍蝇馆子｜玉林路一条街吃到扶墙",
    body: "玉林路是我心中成都最有烟火气的地方🍜\n早上：街口的肥肠粉，二两14块，加个锅盔绝配。\n中午：巷子里的冒菜，素菜论份、荤菜论串，一个人三十块吃撑。\n晚上：路边串串，签子五毛一根，麻辣锅底配一碗冰粉。\n吃完沿着玉林路走一走，小酒馆的歌声飘出来，这一天才算完整。",
    tags: ["美食", "城市漫步", "成都", "苍蝇馆子"],
    coverPrompt:
      "steaming bowl of spicy sweet potato noodles with intestines and a crispy flatbread on a small plastic table at a street side eatery in Chengdu, chili oil glistening, food photography, natural light",
    aspect: "2:3",
    hoursAgo: 75,
    comments: [
      {
        author: "u_bobo",
        body: "重庆人表示成都的串串偏甜，但肥肠粉服气。",
        replies: [{ author: "u_dashu", body: "那你来，我带你吃一家不甜的！" }],
      },
      { author: "u_leo", body: "下个月去成都出差，已收藏。" },
      { author: "u_nina", body: "玉林路的冰粉真的好吃，红糖一定要多加。" },
    ],
  },
  {
    id: "p18",
    author: "u_dashu",
    title: "冬天适合重看的3部温暖电影",
    body: "成都一入冬就阴，周末窝在家里重看了三部片🎬\n《海街日记》：四姐妹的日常，什么都没发生，又什么都发生了。\n《小森林》：看完就想去菜市场买菜，认真做一顿饭。\n《帕特森》：公交司机写诗的一周，平淡里全是光。\n共同点是节奏慢、没有坏人，适合被生活追着跑的时候看。",
    tags: ["电影", "片单", "治愈"],
    coverPrompt:
      "cozy living room at night, a blanket on the sofa, warm lamp light, a projector screen glowing softly, a cup of hot tea on a side table, film photography, soft light, 35mm",
    aspect: "2:3",
    hoursAgo: 160,
    comments: [
      { author: "u_yuer", body: "《帕特森》太爱了，那只狗是影帝。" },
      { author: "u_laozhou", body: "是枝裕和真的很会拍日常的光。" },
      { author: "u_zhouzhou", body: "《小森林》夏秋冬春我都刷了三遍。" },
    ],
  },
  {
    id: "p19",
    author: "u_dashu",
    title: "通勤路上在听的5档中文播客🎧",
    body: "每天地铁四十分钟，全靠播客续命：\n《忽左忽右》：历史和社会，听完像上了一堂课。\n《随机波动》：三个女生聊文化，观点很新鲜。\n《日谈公园》：话题杂，主播很会聊。\n《不合时宜》：适合想深度思考的时候听。\n《螺丝在拧紧》：讲电影的，选片口味和我很像。\n大家有好的推荐也丢给我呀。",
    tags: ["播客", "通勤", "推荐"],
    coverPrompt:
      "person with wireless headphones looking out of a subway train window, city lights blurred outside, back view, moody evening tones, film photography, 35mm",
    aspect: "1:1",
    hoursAgo: 300,
    comments: [
      { author: "u_kevin", body: "补一个聊独立开发的播客，程序员通勤很适合，私信你名字。" },
      { author: "u_bobo", body: "日谈公园+1，我洗碗必听。" },
    ],
  },

  // ───────────── 七七 · 广州 ─────────────
  {
    id: "p20",
    author: "u_qiqi",
    circle: "cat-paradise",
    title: "领养了一只三花，第一周的真实记录",
    body: "上周从救助站领养了一只三花，取名「麻薯」🐱\n第1-2天：躲在沙发底下不出来，我只在旁边放好水和猫砂，不强行抱。\n第3天：半夜偷偷出来吃了猫粮，早上发现碗空了，激动到截图发朋友圈。\n第5天：开始蹭我的腿，还会踩奶了。\n给新手的建议：前一周别急着洗澡，先去医院体检驱虫，然后给它时间就好。",
    tags: ["猫", "领养", "新手养猫"],
    coverPrompt:
      "a shy calico kitten peeking out from under a sofa, soft warm home light, cozy wooden floor, adorable, animal photography, shallow depth of field",
    aspect: "2:3",
    hoursAgo: 2,
    comments: [
      { author: "u_shanshan", body: "麻薯这个名字太可爱了！领养代替购买👍" },
      {
        author: "u_xiaolu",
        body: "想看麻薯踩奶的视频！",
        replies: [{ author: "u_qiqi", body: "下次一定录下来！" }],
      },
      { author: "u_tangtang", body: "躲沙发底下太真实了，朋友家的猫躲了整整一周才出来。" },
    ],
  },
  {
    id: "p21",
    author: "u_qiqi",
    circle: "cat-paradise",
    title: "养猫两年，这6样东西最值",
    body: "养过两只猫，踩过不少坑，留下来的都是真好用的：\n1. 不锈钢宽口碗：防胡须疲劳，比塑料碗卫生。\n2. 流动饮水机：喝水量明显变多。\n3. 豆腐猫砂：粉尘少，结团快。\n4. 猫抓板沙发：比换真沙发便宜多了😂\n5. 逗猫棒：每天陪玩15分钟，晚上不跑酷。\n6. 宠物医疗险：一年几百块，生病时真能救急。",
    tags: ["猫", "好物", "养猫经验"],
    coverPrompt:
      "cozy corner with a stainless steel cat bowl, a water fountain, a cardboard cat scratcher shaped like a sofa and a feather wand toy, a fluffy cat lounging nearby, top light, cute, lifestyle photography",
    aspect: "1:1",
    hoursAgo: 88,
    comments: [
      { author: "u_shanshan", body: "每天陪玩15分钟太重要了，我家那只不玩够半夜就开始蹦迪。" },
      {
        author: "u_xiaolu",
        body: "宠物医疗险选哪种比较好呀？",
        replies: [
          { author: "u_qiqi", body: "主要看手术和住院的报销额度和免赔，具体可以私信聊～" },
        ],
      },
    ],
  },
  {
    id: "p22",
    author: "u_qiqi",
    circle: "foodie-map",
    title: "零失败巴斯克，空气炸锅也能做",
    body: "第一次做巴斯克就成功了，配方分享🧁\n奶油奶酪250g、细砂糖60g、鸡蛋2个、淡奶油120ml、玉米淀粉8g。\n全部室温软化后依次拌匀，过筛一次口感更细腻。\n烤箱220度烤22分钟；空气炸锅180度18分钟，表面焦了就盖锡纸。\n放冰箱冷藏一晚再吃，中间是流心的，绝了。",
    tags: ["烘焙", "甜品", "配方"],
    coverPrompt:
      "burnt basque cheesecake with a caramelized dark top, one slice cut out showing a creamy molten center, on parchment paper, rustic wooden table, food photography, natural light",
    aspect: "2:3",
    hoursAgo: 150,
    comments: [
      { author: "u_tangtang", body: "冷藏一晚是关键！我以前等不及直接吃，口感像鸡蛋羹哈哈。" },
      { author: "u_leo", body: "热量我就不问了，先收藏。" },
    ],
  },
  {
    id: "p23",
    author: "u_qiqi",
    title: "用羊毛毡戳了一只迷你麻薯",
    body: "给新来的三花戳了一个羊毛毡版本，花了整整两个晚上🧶\n材料：白、橘、黑三色羊毛，粗细戳针各一根，一块海绵垫。\n心得：先用白色戳出身体形状，再一点点铺色块；眼睛用黑色珠子，比戳出来的更有神。\n戳到手指好几次，但看到成品那一刻都值了。\n下次想试试戳朋友家的猫，有人想要定制吗？",
    tags: ["手作", "猫", "羊毛毡"],
    coverPrompt:
      "tiny needle felted calico cat figurine sitting on a palm, wool fibers and felting needles on a foam pad, soft window light, cute, macro photography",
    aspect: "1:1",
    hoursAgo: 22,
    comments: [
      { author: "u_nina", body: "三花配色最难戳了，你这个色块过渡好自然。" },
      {
        author: "u_shanshan",
        body: "想要！我家狸花能做吗？",
        replies: [{ author: "u_qiqi", body: "可以呀，发几张正脸和侧面的照片给我～" }],
      },
    ],
  },

  // ───────────── Kevin 写代码 · 深圳 ─────────────
  {
    id: "p24",
    author: "u_kevin",
    circle: "code-night",
    title: "下班写独立开发，第一个月赚了83块",
    body: "今年给自己定的目标：做一个能自己赚钱的小产品。\n做的是帮健身党记录组数的小程序，从想法到上线用了6周，每天晚上9点写到12点。\n上线第一个月：用户312个，付费7人，收入83块💻\n钱很少，但第一笔收入到账的通知，比发工资还开心。\n下一步加数据统计页面，想好好做下去。",
    tags: ["编程", "健身", "独立开发"],
    coverPrompt:
      "late night home desk with a glowing laptop and a smartphone showing colorful abstract shapes, a dumbbell and a cup of coffee beside them, warm desk lamp, cozy, 3d render, soft colors",
    aspect: "2:3",
    hoursAgo: 18,
    comments: [
      { author: "u_momo", body: "83块也是从0到1！冲！" },
      {
        author: "u_zhouzhou",
        body: "请问小程序是用什么框架写的？",
        replies: [
          { author: "u_kevin", body: "Taro + 云开发，后端几乎不用管，很适合一个人做。" },
        ],
      },
      { author: "u_leo", body: "健身党来了，已经在用了，组间休息计时很好用。" },
    ],
  },
  {
    id: "p25",
    author: "u_kevin",
    circle: "code-night",
    title: "零基础转码，我会这样安排半年",
    body: "常被问怎么入门编程，分享一条最不容易放弃的路线：\n第1个月：Python 基础，每天两道简单题，别一上来就啃算法。\n第2-3个月：做一个自己真想用的小项目，比如记账、待办。\n第4个月：学 Git 和基础 Linux 命令，把项目放上 GitHub。\n第5-6个月：选一个方向深入，前端后端都行。\n最重要的不是天赋，是每天都写一点。",
    tags: ["编程", "学习路线", "转码"],
    coverPrompt:
      "neat study desk with an open notebook of handwritten flowcharts, a laptop, a rubber duck and sticky notes, morning sunlight, minimal, cute illustration, pastel colors",
    aspect: "2:3",
    hoursAgo: 110,
    comments: [
      { author: "u_zhouzhou", body: "做一个自己真想用的小项目，这条太对了，我就是这么入门的。" },
      {
        author: "u_momo",
        body: "补充：遇到问题先自己查半小时，再去问人或者问 AI。",
        replies: [{ author: "u_kevin", body: "对，查的过程本身就是在学。" }],
      },
    ],
  },
  {
    id: "p26",
    author: "u_kevin",
    title: "写代码三年，键盘终于选定了这把",
    body: "从薄膜换到机械，前后买了五把，最后留下的是一把75%配列的客制化键盘。\n轴体：线性轴，打字轻、声音闷，晚上写代码不吵室友。\n键帽：PBT 材质，用久了不打油。\n配列：75% 保留了方向键和F区，比60%更适合写代码。\n预算400左右就能入门，别被「越贵越好」带偏，适合自己手感的才是好键盘。",
    tags: ["数码", "编程", "机械键盘"],
    coverPrompt:
      "close-up of a compact 75 percent mechanical keyboard with cream and sage keycaps on a wooden desk, soft side light, shallow depth of field, product photography",
    aspect: "3:2",
    hoursAgo: 200,
    comments: [
      { author: "u_momo", body: "线性轴+深夜写代码，懂了。" },
      {
        author: "u_leo",
        body: "求个具体型号！",
        replies: [{ author: "u_kevin", body: "评论区不好推牌子，私信你～" }],
      },
    ],
  },
  {
    id: "p27",
    author: "u_kevin",
    title: "久坐程序员的30分钟居家训练",
    body: "每天坐12小时，腰和肩开始抗议，给自己定了一套不用去健身房的训练💪\n热身：猫牛式、肩绕环各1分钟。\n主训练：深蹲、俯卧撑、臀桥、平板支撑，每个40秒休息20秒，做4轮。\n收尾：靠墙天使和髋屈肌拉伸各2分钟。\n坚持两个月，腰不酸了，下午也没那么困。bug 还是会有，但人精神多了。",
    tags: ["健身", "编程", "居家训练"],
    coverPrompt:
      "person doing a plank on a yoga mat in a small bright living room next to a desk with a laptop, side view, morning light, minimal, lifestyle photography",
    aspect: "2:3",
    hoursAgo: 250,
    comments: [
      {
        author: "u_leo",
        body: "可以再加个弹力带划船，练背超有效。",
        replies: [{ author: "u_kevin", body: "收到，弹力带已下单。" }],
      },
    ],
  },

  // ───────────── 鱼儿 · 厦门 ─────────────
  {
    id: "p28",
    author: "u_yuer",
    circle: "indie-music",
    title: "一个人去 livehouse，其实很自在",
    body: "上周五一个人去看了一场民谣现场，突然理解了为什么有人那么爱 livehouse🎸\n不用照顾别人的情绪，站哪儿都行，听到喜欢的歌就跟着唱。\n小技巧：提前半小时到，站在调音台旁边音质最好；包尽量小，寄存要排队。\n散场后沿着沙坡尾走回家，海风吹着，耳朵还在嗡嗡响，整个人轻飘飘的。",
    tags: ["独立音乐", "厦门", "一个人"],
    coverPrompt:
      "small intimate livehouse with a folk singer on stage under warm amber and pink lights, audience silhouettes from behind, hazy atmosphere, film grain, 35mm",
    aspect: "2:3",
    hoursAgo: 26,
    comments: [
      { author: "u_xiaoyu", body: "调音台旁边那个位置是真的懂行。" },
      { author: "u_bobo", body: "沙坡尾晚上散步太舒服了。" },
      { author: "u_dashu", body: "一个人看现场+1，反而更投入。" },
    ],
  },
  {
    id: "p29",
    author: "u_yuer",
    circle: "coffee-lab",
    title: "鼓浪屿避开人潮，我找到一家安静书咖",
    body: "鼓浪屿白天人挤人，但走到内厝澳那一侧，会安静很多。\n在一栋老别墅里找到一家书咖，院子里有棵很老的榕树，只听得到翻书声和鸟叫。\n一杯手冲35，店里的书可以随便看，我坐了整整一个下午，读完半本《海边的卡夫卡》📖\n建议工作日去，坐早上第一班船，九点前上岛，岛上就是你的。",
    tags: ["阅读", "咖啡", "鼓浪屿", "安静"],
    coverPrompt:
      "quiet courtyard of an old colonial villa cafe on a small island, a huge banyan tree, a cup of coffee and a novel on a wooden table, dappled sunlight, film photography, soft light",
    aspect: "3:2",
    hoursAgo: 55,
    comments: [
      {
        author: "u_xiaolu",
        body: "老别墅+榕树+书，完全是我的理想周末。",
        replies: [{ author: "u_yuer", body: "下次来厦门我带你去！" }],
      },
      { author: "u_anan", body: "坐第一班船这个建议太实用了。" },
    ],
  },
  {
    id: "p30",
    author: "u_yuer",
    title: "沙溪古镇住了一周，慢得刚刚好",
    body: "飞到丽江再坐车去沙溪，在这个小古镇住了一周。\n每天的日程：睡到自然醒，去寺登街吃饵丝，下午骑车去田边看黑惠江，晚上听客栈老板弹吉他。\n住宿：古镇边上的小院，一晚160，有猫有书。\n沙溪不适合打卡，适合发呆。如果你也累了，可以来这里什么都不做。",
    tags: ["旅行", "云南", "慢旅行"],
    coverPrompt:
      "ancient Yunnan village with earthen walls and wooden houses, golden rice fields and distant mountains, a bicycle leaning against a wall, late afternoon light, film photography, 35mm",
    aspect: "2:3",
    hoursAgo: 185,
    comments: [
      { author: "u_shanshan", body: "昆明人路过，沙溪真的是云南最慢的地方。" },
      { author: "u_ajie", body: "骑车去田边那段好想去。" },
      { author: "u_xiaoyu", body: "听客栈老板弹吉他，这就是我想要的生活。" },
    ],
  },
  {
    id: "p31",
    author: "u_yuer",
    circle: "indie-music",
    title: "冬夜循环歌单｜陪我读完一本书",
    body: "厦门冬天也会冷，晚上窝着看书就放这几首🎧\n陈绮贞《旅行的意义》、落日飞车《My Jinji》、Deca Joins《海浪》、万能青年旅店《揪心的玩笑与漫长的白日梦》。\n前半段轻一点，后半段放了几首纯音乐，适合睡前。\n完整歌单放在主页，欢迎交换你的私藏。",
    tags: ["独立音乐", "阅读", "歌单"],
    coverPrompt:
      "vinyl record player on a wooden shelf beside a stack of books and a warm lamp, a cup of tea, rainy window at night, cozy, film photography, soft light",
    aspect: "1:1",
    hoursAgo: 270,
    comments: [
      { author: "u_xiaoyu", body: "Deca Joins 的《海浪》！品味一致，握手🤝" },
      { author: "u_dashu", body: "万青那首前奏一响，整个人就安静下来了。" },
    ],
  },

  // ───────────── 老周的胶片 · 北京 ─────────────
  {
    id: "p32",
    author: "u_laozhou",
    circle: "film-photo",
    title: "胶片入门第一台相机，别一上来就买贵的",
    body: "拍了十几年胶片，最常被问「第一台买什么」。我的建议：\n预算500内：二手傻瓜机，自带闪光，拍日常足够。\n预算1500左右：尼康FM2或美能达X-700，全手动，适合想学曝光的人。\n胶卷：先用柯达Gold 200这类民用卷练手，一卷五十左右。\n别急着买镜头，先拍完十卷再说📷",
    tags: ["摄影", "胶片", "新手入门"],
    coverPrompt:
      "a vintage manual 35mm film camera and a compact point-and-shoot camera side by side on a wooden table with a few rolls of film, warm window light, nostalgic, film photography, kodak portra colors",
    aspect: "2:3",
    hoursAgo: 15,
    comments: [
      {
        author: "u_xiaoyu",
        body: "FM2 入手一年，到现在还在学曝光哈哈。",
        replies: [{ author: "u_laozhou", body: "学曝光最好的老师，就是废掉的那几张。" }],
      },
      { author: "u_xiaolu", body: "傻瓜机真的随手好用，我包里常备一台。" },
      {
        author: "u_nina",
        body: "胶卷越来越贵了，有什么省钱的办法吗？",
        replies: [
          { author: "u_laozhou", body: "可以试试过期卷或分装卷，颜色会有点漂，但常有惊喜。" },
        ],
      },
    ],
  },
  {
    id: "p33",
    author: "u_laozhou",
    circle: "film-photo",
    title: "拍完第一卷胶片，冲扫这样选不踩坑",
    body: "很多人拍完第一卷，就卡在冲扫这一步，简单说一下：\n冲洗：C41彩色负片最常见，北京的冲扫店一卷二三十元，一般3到5天出片。\n扫描：普通精度够发朋友圈，想放大打印就加钱做高精扫。\n一定记得把底片要回来，那是你唯一的「原图」。\n第一卷废掉一半很正常，我第一卷只有4张能看🎞️",
    tags: ["摄影", "胶片", "冲扫"],
    coverPrompt:
      "strips of developed color negative film hanging to dry in a small darkroom lit by a red safelight, film photography, moody, grainy",
    aspect: "1:1",
    hoursAgo: 132,
    comments: [
      { author: "u_xiaolu", body: "底片要回来+1，之前有家店差点把我的底片弄丢。" },
      { author: "u_xiaoyu", body: "第一卷只有4张能看，突然有信心了哈哈。" },
    ],
  },
  {
    id: "p34",
    author: "u_laozhou",
    circle: "film-photo",
    title: "鼓楼扫街一下午，胶片里的北京冬天",
    body: "周日带着FM2去鼓楼一带扫街，装的是Portra 400。\n路线：鼓楼→烟袋斜街→银锭桥→后海→南锣，绕一圈大概3小时。\n北京冬天的光很硬，下午三点后太阳低了，胡同墙上的影子特别好看。\n最喜欢的一张，是冰面上一位遛弯的大爷冲我笑了一下。\n扫街的礼貌：拍人前先点头示意，对方摆手就别拍。",
    tags: ["摄影", "城市漫步", "北京", "扫街"],
    coverPrompt:
      "quiet Beijing hutong alley in winter afternoon, long shadows on grey brick walls, a bicycle and red lanterns, low warm sunlight, film photography, kodak portra 400, 35mm",
    aspect: "3:2",
    hoursAgo: 48,
    comments: [
      { author: "u_momo", body: "北京人表示烟袋斜街冬天确实好拍。" },
      { author: "u_bobo", body: "扫街的礼貌那段很重要👍" },
      { author: "u_xiaolu", body: "Portra 400 拍冬天的暖色太温柔了。" },
    ],
  },
  {
    id: "p35",
    author: "u_laozhou",
    title: "资料馆看老片，是北京给影迷的礼物",
    body: "住在北京最幸福的事之一，是能去中国电影资料馆看老片🎬\n票价几十块，片单每月更新，最近在放费里尼和小津的修复版。\n在大银幕上看《东京物语》，全场安静得能听见呼吸。\n抢票小技巧：关注资料馆的公众号，每月下旬放出下个月排片，热门场次几分钟就没了。\n看完去附近的胡同走一走，像从电影里走了出来。",
    tags: ["电影", "北京", "资料馆"],
    coverPrompt:
      "empty vintage cinema hall with red velvet seats and a glowing screen showing a black and white scene, soft projector beam, nostalgic, film photography, grainy",
    aspect: "2:3",
    hoursAgo: 215,
    comments: [
      { author: "u_dashu", body: "羡慕北京影迷！成都也想要这样的地方。" },
      { author: "u_zhouzhou", body: "大银幕看《东京物语》，想想就要哭。" },
      { author: "u_yuer", body: "下次去北京一定去一次。" },
    ],
  },

  // ───────────── 糖糖 · 南京 ─────────────
  {
    id: "p36",
    author: "u_tangtang",
    circle: "coffee-lab",
    title: "南京一人食咖啡店，安静到能听见雨",
    body: "在颐和路附近发现一家小咖啡馆，特别适合一个人发呆。\n民国老房子改的，木地板走起来吱呀响，窗外是一排梧桐。\n店主自己烤的司康很好吃，配一杯热拿铁一共48块。\n下雨天去最好，听着雨声看书或者写写日记，一下午很快就过去了☕\n店里偏暗，不太适合拍照打卡，但这正是它安静的原因。",
    tags: ["咖啡", "烘焙", "南京", "独处"],
    coverPrompt:
      "rainy window of an old house cafe with plane trees outside, a latte and a scone on a wooden table, a diary and pen, dim cozy interior, film photography, soft light, 35mm",
    aspect: "2:3",
    hoursAgo: 70,
    comments: [
      { author: "u_anan", body: "下雨天+咖啡+日记，完美的一个人周末。" },
      { author: "u_xiaolu", body: "店里暗才安静，这句说到心里了。" },
      {
        author: "u_qiqi",
        body: "自己烤的司康！是原味还是蔓越莓的？",
        replies: [{ author: "u_tangtang", body: "原味和伯爵红茶两种，伯爵那款更香！" }],
      },
    ],
  },
  {
    id: "p37",
    author: "u_tangtang",
    circle: "foodie-map",
    title: "老门东一条街，南京小吃吃一圈",
    body: "带外地朋友来南京，我一定拉去老门东🍜\n鸭血粉丝汤：汤要清、鸭血要嫩，一碗十几块。\n小笼包：皮薄汁多，先咬个小口吸汤。\n梅花糕和赤豆元宵：甜口收尾，冬天吃最暖。\n鸭油酥烧饼：刚出炉的最香，排队也值。\n人均50吃到撑，建议工作日去，周末真的人从众。",
    tags: ["美食", "南京", "小吃"],
    coverPrompt:
      "bowl of duck blood vermicelli soup with soup dumplings and sesame flatbread on an old wooden table, steam rising, traditional street in background, food photography, top view, natural light",
    aspect: "2:3",
    hoursAgo: 105,
    comments: [
      { author: "u_bobo", body: "鸭血粉丝汤一定要加辣油！" },
      {
        author: "u_dashu",
        body: "梅花糕记下了，下次去南京就按你这个吃。",
        replies: [{ author: "u_tangtang", body: "来南京找我呀，带你吃本地人才知道的那家。" }],
      },
    ],
  },
  {
    id: "p38",
    author: "u_tangtang",
    title: "在家做可颂失败了5次，终于成功了🥐",
    body: "可颂是我做过最难的面包，没有之一。\n失败经验：黄油太软会漏油，开酥时面团太硬会断层，发酵温度太高层次会塌。\n成功配方：高筋粉250g、片状黄油150g，三折三次，每次冷藏30分钟。\n最后发酵26度，烤箱200度烤18分钟。\n切开看到蜂窝状组织的那一刻，我在厨房尖叫了。",
    tags: ["烘焙", "美食", "可颂"],
    coverPrompt:
      "freshly baked golden croissants on a cooling rack, one cut in half showing a perfect honeycomb interior, flour dusted marble counter, food photography, natural light",
    aspect: "1:1",
    hoursAgo: 175,
    comments: [
      {
        author: "u_qiqi",
        body: "我每次都漏油，片状黄油是怎么处理的呀？",
        replies: [
          { author: "u_tangtang", body: "关键是全程控温，厨房最好别超过22度，面团和黄油软硬要一致。" },
        ],
      },
      { author: "u_leo", body: "这层次太专业了，想直接下单。" },
    ],
  },
  {
    id: "p39",
    author: "u_tangtang",
    title: "小个子冬天穿搭，大衣这样选显高",
    body: "155的小个子，冬天最怕被大衣吞掉👟\n心得一：大衣长度到膝盖上方5厘米，露出小腿最显高。\n心得二：同色系穿搭，比如燕麦色大衣配米白毛衣，视觉上更修长。\n心得三：鞋子选厚底乐福鞋或短靴，裤脚盖住鞋面一半。\n最近最爱的一套：灰色羊毛大衣、白色高领、深蓝直筒牛仔裤、棕色乐福鞋，去咖啡店坐着也好看。",
    tags: ["穿搭", "小个子", "冬季"],
    coverPrompt:
      "back view of a petite woman in an oatmeal wool coat and loafers walking on a tree lined street in winter, soft overcast light, fashion photography, film tones",
    aspect: "2:3",
    hoursAgo: 330,
    comments: [{ author: "u_xiaoyu", body: "同色系真的很显高，男生也适用。" }],
  },

  // ───────────── 小宇 · 武汉 ─────────────
  {
    id: "p40",
    author: "u_xiaoyu",
    title: "26岁开始学滑板，第一个月的进度",
    body: "一直觉得滑板是小孩子的事，26岁终于下定决心学🛹\n第一周：只学站和推，摔了三次，手掌擦破，赶紧买了护具。\n第二周：能连续推20米，学会用后脚刹车。\n第三四周：开始练 ollie，到现在只能跳起两厘米。\n武汉的朋友推荐江滩的广场，地面平，晚上人多但很友好，有大哥会主动教。\n别怕摔，戴好护具就行。",
    tags: ["滑板", "新手入门", "武汉"],
    coverPrompt:
      "back view of a young skateboarder practicing on a wide riverside plaza at dusk, city skyline and bridge in the distance, knee pads, warm sunset light, film photography, 35mm",
    aspect: "2:3",
    hoursAgo: 10,
    comments: [
      { author: "u_kevin", body: "26岁算什么，我快30才开始健身，冲！" },
      { author: "u_yuer", body: "江滩晚上的氛围太好了。" },
      { author: "u_nina", body: "ollie 跳起两厘米也是起飞！" },
    ],
  },
  {
    id: "p41",
    author: "u_xiaoyu",
    circle: "film-photo",
    title: "拍滑板照片，低机位才是灵魂",
    body: "和板友互相拍了半年，总结几个出片技巧📷\n1. 机位放低：手机几乎贴地，人和板会显得又高又有张力。\n2. 用连拍：ollie 最高点只有零点几秒，靠连拍来挑。\n3. 傍晚逆光：拍剪影，比白天好看十倍。\n4. 超广角贴近拍，板子会有冲出画面的感觉。\n最近最满意的一张，是汉口江滩夕阳下朋友腾空的剪影。",
    tags: ["滑板", "摄影", "运动摄影"],
    coverPrompt:
      "low angle silhouette of a skateboarder mid-air doing an ollie against a vivid orange sunset sky by a river, dynamic, film photography, 35mm",
    aspect: "3:2",
    hoursAgo: 145,
    comments: [
      { author: "u_laozhou", body: "低机位+逆光剪影，经典又好用。" },
      { author: "u_ajie", body: "连拍这招拍徒步跳跃照也好用！" },
    ],
  },
  {
    id: "p42",
    author: "u_xiaoyu",
    circle: "indie-music",
    title: "武汉听现场，VOX之外还能去哪儿",
    body: "武汉是独立音乐的老地方，VOX 大家都知道，再推荐几个：\n1. 江汉路附近的小场子：小乐队多，票价五六十到八十，离舞台超近。\n2. 光谷那边的新场地：音响很好，周末常有电子专场。\n3. 夏天的江滩草地音乐节：带块野餐垫，吹着江风听歌。\n看现场小建议：穿运动鞋、带耳塞，散场后吃一碗热干面再回家🎸",
    tags: ["独立音乐", "武汉", "livehouse"],
    coverPrompt:
      "crowd silhouettes raising hands in a small dark livehouse, neon pink and purple stage lights, haze and light beams, energetic, film grain",
    aspect: "2:3",
    hoursAgo: 35,
    comments: [
      { author: "u_yuer", body: "带耳塞这条太对了，保护好耳朵才能听一辈子现场。" },
      { author: "u_dashu", body: "散场来碗热干面，武汉人的仪式感。" },
    ],
  },
  {
    id: "p43",
    author: "u_xiaoyu",
    title: "滑板男孩的街头穿搭，舒服最重要",
    body: "滑板穿搭的原则只有一个：耐磨、舒服、摔了不心疼👟\n上衣：宽松卫衣或 oversize T恤，深色耐脏。\n裤子：工装裤或直筒牛仔，膝盖那块要厚。\n鞋子：一定要板鞋，平底、鞋面耐磨，经典帆布款入门最稳。\n配件：渔夫帽和小挎包，装手机钥匙和护具。\n这身穿去 livehouse 也不违和。",
    tags: ["穿搭", "滑板", "街头"],
    coverPrompt:
      "flat lay of streetwear outfit on concrete floor, oversized grey hoodie, khaki cargo pants, canvas skate shoes, bucket hat and a skateboard, top view, natural light, fashion photography",
    aspect: "2:3",
    hoursAgo: 290,
    comments: [],
  },

  // ───────────── 安安 · 杭州 ─────────────
  {
    id: "p44",
    author: "u_anan",
    circle: "coffee-lab",
    title: "杭州能待一下午的书店咖啡，不赶客",
    body: "在杭州找了半年，终于找到一家可以安心坐一下午的书店咖啡。\n就在北山街附近，二楼落地窗正对宝石山，桌子之间隔得很开。\n店里有个规定：不能大声打电话，所以特别安静。\n我一般点一杯燕麦拿铁（34），带上笔记本写写东西或者看书。\n周末早上十点前到，能抢到窗边的单人座📚",
    tags: ["咖啡", "阅读", "杭州", "独处"],
    coverPrompt:
      "single seat by a floor-to-ceiling window in a quiet bookstore cafe overlooking green hills and a lake, an oat latte and an open book, nobody around, soft daylight, film photography, 35mm",
    aspect: "2:3",
    hoursAgo: 6,
    comments: [
      {
        author: "u_ajie",
        body: "北山街那一片确实安静，走完宝石山正好去坐坐。",
        replies: [{ author: "u_anan", body: "对！爬完宝石山去喝一杯，周末完美闭环。" }],
      },
      { author: "u_xiaolu", body: "不能大声打电话这个规定太好了。" },
      { author: "u_tangtang", body: "落地窗对着宝石山，好想去。" },
    ],
  },
  {
    id: "p45",
    author: "u_anan",
    title: "坚持晨练瑜伽100天，身体的变化",
    body: "去年秋天开始，每天早上练20分钟瑜伽，到今天刚好100天🧘\n变化一：肩颈不再僵硬，以前每天下午都想贴膏药。\n变化二：睡眠变好了，入睡快了很多。\n变化三：体态改善，同事说我站得更直了。\n入门推荐：先跟着视频练拜日式A，每天3到5组，不追难度，重在呼吸。\n不用买昂贵装备，一张防滑垫就够了。",
    tags: ["瑜伽", "晨练", "坚持打卡"],
    coverPrompt:
      "woman practicing a gentle yoga pose on a mat in a bright minimalist room at sunrise, side view, plants by the window, calm, soft light, lifestyle photography",
    aspect: "2:3",
    hoursAgo: 85,
    comments: [
      { author: "u_kevin", body: "拜日式我也在练，久坐党福音。" },
      { author: "u_leo", body: "练完力量再做瑜伽拉伸，恢复快很多。" },
      { author: "u_shanshan", body: "晨间瑜伽+阳台植物，好有生活感。" },
    ],
  },
  {
    id: "p46",
    author: "u_anan",
    title: "在阳台植物堆里练瑜伽🌿",
    body: "把阳台改成了一个小小的瑜伽角。\n地上铺一张软木瑜伽垫，周围放了龟背竹、琴叶榕、吊兰和一盆迷迭香。\n早上练完，顺手给植物浇水、擦叶子，像另一种冥想。\n迷迭香的味道很提神，冬天阳光斜着照进来，整个人都是暖的。\n小空间也可以有自己的仪式感。",
    tags: ["瑜伽", "植物", "阳台改造"],
    coverPrompt:
      "cozy small balcony yoga corner with a cork yoga mat surrounded by potted monstera, fiddle leaf fig and rosemary, warm winter sunlight streaming in, calm, lifestyle photography, soft light",
    aspect: "1:1",
    hoursAgo: 190,
    comments: [
      {
        author: "u_xiaolu",
        body: "琴叶榕养得好好，我的叶子掉光了。",
        replies: [{ author: "u_anan", body: "琴叶榕最怕挪位置！找个固定的亮处放着，别再动它。" }],
      },
      { author: "u_qiqi", body: "迷迭香好香，我也想种一盆。" },
    ],
  },
  {
    id: "p47",
    author: "u_anan",
    title: "睡前读书的习惯，让我少刷了2小时手机",
    body: "今年最大的改变：睡前不碰手机，换成读书。\n方法：手机放客厅充电，床头只放一本纸质书和一盏小台灯。\n这个月在读：《瓦尔登湖》《人生海海》《置身事内》。\n刚开始会焦虑，一周后就习惯了，读二十页就困，睡得比以前好。\n想试试的话，可以先从小说开始，别选太难啃的。",
    tags: ["阅读", "习惯", "书单"],
    coverPrompt:
      "bedside table with a small warm reading lamp, a stack of paperback books and a cup of chamomile tea, cozy bedroom at night, soft light, film photography",
    aspect: "2:3",
    hoursAgo: 240,
    comments: [{ author: "u_yuer", body: "《人生海海》！上周刚读完。手机放客厅这招我也要试试。" }],
  },

  // ───────────── 阿乐 Leo · 上海 ─────────────
  {
    id: "p48",
    author: "u_leo",
    circle: "weekend-hikers",
    title: "健身三年，第一次徒步被山教育了",
    body: "以为自己体能不错，结果第一次徒步就被教做人。\n上海周边能爬的山不多，我选了松江的天马山和佘山，加上中间的田间小路，一共走了12公里。\n问题出在下坡：大腿前侧酸到第二天下楼梯要扶墙。\n教训：健身房练的是力量，爬山考验的是耐力和下坡控制。\n下次准备带上登山杖，再去杭州试试正经线路🥾",
    tags: ["徒步", "健身", "新手", "上海"],
    coverPrompt:
      "back view of a man in sportswear walking up a forest trail on a small green hill, stone steps, autumn trees, morning light, film photography, 35mm",
    aspect: "2:3",
    hoursAgo: 28,
    comments: [
      {
        author: "u_ajie",
        body: "下坡最考验股四头肌和膝盖，来杭州我带你走九溪那条！",
        replies: [{ author: "u_leo", body: "好呀，说定了！" }],
      },
      { author: "u_shanshan", body: "健身党第一次徒步的通病哈哈，下坡小碎步就好了。" },
      { author: "u_kevin", body: "上海能爬的山确实太少了。" },
    ],
  },
  {
    id: "p49",
    author: "u_leo",
    title: "健身党在上海外食，这几家高蛋白不踩雷",
    body: "减脂期也不想天天吃水煮鸡胸，整理了几种上海外食好选择：\n1. 牛肉面馆：牛腱子加量，一碗蛋白质40g+。\n2. 轻食店：三文鱼波奇饭，58元，米饭可以换藜麦。\n3. 潮汕牛肉火锅：清汤锅底，多吃牛肉少吃丸子。\n4. 便利店应急：鸡胸肉、茶叶蛋、无糖豆浆。\n原则：先吃蛋白质和蔬菜，主食放最后。",
    tags: ["健身", "美食", "减脂", "上海"],
    coverPrompt:
      "colorful salmon poke bowl with quinoa, avocado, edamame and greens on a light wooden table, healthy meal, food photography, top view, natural light",
    aspect: "1:1",
    hoursAgo: 125,
    comments: [
      { author: "u_tangtang", body: "潮汕牛肉火锅清汤锅底，减脂也能很快乐。" },
      { author: "u_bobo", body: "便利店应急组合太真实了。" },
    ],
  },
  {
    id: "p50",
    author: "u_leo",
    title: "一个背包出差旅行，我的数码装备清单",
    body: "一年出差加旅行飞了30多次，数码装备精简成了这些：\n手机：主力拍照，配一个磁吸充电宝。\n氮化镓充电头：65W，一个头搞定电脑、手机、耳机。\n降噪耳机：飞机上的救命神器。\n小型运动相机：徒步和潜水都能拍。\n收纳包：线材全放一起，安检掏出来不手忙脚乱。\n全部加起来不到2公斤，轻装才能走得远。",
    tags: ["数码", "旅行", "装备清单"],
    coverPrompt:
      "neat flat lay of travel tech gear, compact charger, noise cancelling headphones, small action camera, power bank and cable organizer pouch beside a backpack, top view, product photography, natural light",
    aspect: "3:2",
    hoursAgo: 225,
    comments: [
      { author: "u_kevin", body: "氮化镓充电头真的是出差神器。" },
      { author: "u_ajie", body: "运动相机我也有，记录徒步很好用。" },
      { author: "u_yuer", body: "降噪耳机+1，坐飞机必备。" },
    ],
  },

  // ───────────── 波波 · 重庆 ─────────────
  {
    id: "p51",
    author: "u_bobo",
    circle: "foodie-map",
    title: "重庆人私藏的小面清单，不是网红店",
    body: "外地朋友来重庆总问吃哪家小面，说几家我上班路上常吃的：\n较场口附近的老店：豌杂面一两9块，豌豆粑软，杂酱香。\n南岸的一家社区面馆：只开早上，牛肉面汤底熬了一夜。\n点单要说「干溜」或「宽汤」，辣度说「微辣」，本地的微辣也很辣🌶️\n配一碗冰豆浆，早上七点的重庆，才是真的重庆。",
    tags: ["美食", "重庆", "小面"],
    coverPrompt:
      "bowl of Chongqing noodles topped with minced pork and mushy peas in red chili oil, a glass of soy milk beside it, old small noodle shop table, steam, food photography, natural light",
    aspect: "2:3",
    hoursAgo: 4,
    comments: [
      {
        author: "u_dashu",
        body: "成都人来认领：较场口那家我吃过，豌杂确实绝。",
        replies: [{ author: "u_bobo", body: "成都兄弟懂行！" }],
      },
      { author: "u_leo", body: "「本地的微辣也很辣」，这个提醒救命。" },
      { author: "u_tangtang", body: "冰豆浆配小面，好想试试这个组合。" },
    ],
  },
  {
    id: "p52",
    author: "u_bobo",
    title: "重庆山城步道，比洪崖洞好逛十倍",
    body: "来重庆别只去洪崖洞，推荐一条本地人散步的路线🚶\n山城第三步道：从中山四路一路往下走到老街，全是石阶和老房子，下坡不累。\n途中能看到防空洞改的茶馆、坐在门口打牌的嬢嬢，还有屋顶上晒太阳的猫。\n终点附近有家老火锅，走饿了刚好吃一顿。\n建议傍晚去，夕阳照在吊脚楼上，层层叠叠很好拍。",
    tags: ["城市漫步", "重庆", "路线"],
    coverPrompt:
      "steep stone stairway winding between old stilt houses on a Chongqing hillside at sunset, a cat sitting on a rooftop, layered buildings, warm golden light, film photography, 35mm",
    aspect: "2:3",
    hoursAgo: 98,
    comments: [
      { author: "u_laozhou", body: "石阶和老房子，太适合扫街了。" },
      { author: "u_xiaolu", body: "防空洞茶馆好有意思，记下了。" },
    ],
  },
  {
    id: "p53",
    author: "u_bobo",
    title: "和朋友做播客一年，聊了52期电影",
    body: "去年和大学室友开了一档聊电影的播客，每周一期，今天刚好第52期🎧\n设备：两个USB麦克风，一共不到600块，就在客厅录。\n剪辑：用免费软件，去掉口癖和长停顿，一期要剪3小时左右。\n听众不多，两千出头，但每次有人留言说「因为你们去看了这部电影」，就觉得值了。\n下一期想聊《花样年华》，有想听的片子可以留言。",
    tags: ["播客", "电影", "坚持"],
    coverPrompt:
      "two podcast microphones on a cozy living room coffee table with headphones, notes and two cups of tea, warm lamp light, film posters blurred in the background, lifestyle photography, soft light",
    aspect: "1:1",
    hoursAgo: 165,
    comments: [
      {
        author: "u_dashu",
        body: "求播客名字！通勤刚好缺一档电影类的。",
        replies: [{ author: "u_bobo", body: "私信你啦～" }],
      },
      { author: "u_yuer", body: "《花样年华》！一定要聊聊配乐。" },
      { author: "u_kevin", body: "坚持一年太不容易了，做播客最难的就是坚持。" },
    ],
  },

  // ───────────── Nina · 成都 ─────────────
  {
    id: "p54",
    author: "u_nina",
    circle: "ai-art-lab",
    title: "用 AI 做了一套成都方言表情包",
    body: "用 AI 画了一只熊猫当主角，配上成都方言，做成了一套16个表情包🐼\n流程：先定好角色形象，写一段固定的角色描述，再一张张出不同表情和动作。\n最难的是角色一致性，我的办法是每次都带同一句描述，再用参考图锁住风格。\n文字是后期自己加的，AI 写中文还是不太行。\n「巴适得板」那张最受朋友欢迎哈哈。",
    tags: ["AI 绘画", "表情包", "成都"],
    coverPrompt:
      "sticker sheet of a cute chubby panda character in different poses, eating noodles, sleeping, waving, holding tea, white outlines, pastel background, cute illustration, pastel colors",
    aspect: "1:1",
    hoursAgo: 20,
    comments: [
      {
        author: "u_momo",
        body: "角色一致性那段太有用了，可以再试试角色参考图参数。",
        replies: [{ author: "u_nina", body: "试过！配合固定描述词效果更稳。" }],
      },
      { author: "u_dashu", body: "成都人必须支持，巴适得板！" },
      { author: "u_zhouzhou", body: "求表情包下载！" },
    ],
  },
  {
    id: "p55",
    author: "u_nina",
    circle: "ai-art-lab",
    title: "AI 设计图案，手工做成了刺绣胸针",
    body: "把 AI 画画和手作结合了一下，效果意外地好🧵\n先用 AI 生成一批「小花+小动物」的扁平图案，挑了三张最喜欢的。\n然后描到布上，用法式刺绣绣出来：轮廓用回针绣，填色用缎面绣。\n一个胸针大概绣4小时，背面缝上毛毡和别针就完成了。\nAI 负责灵感，手负责温度，我很喜欢这种合作。",
    tags: ["手作", "AI 绘画", "刺绣"],
    coverPrompt:
      "handmade embroidered brooches shaped like tiny flowers and a little fox on linen fabric, embroidery hoop, colorful threads and needle, soft daylight, macro photography, pastel tones",
    aspect: "2:3",
    hoursAgo: 112,
    comments: [
      { author: "u_qiqi", body: "「AI 负责灵感，手负责温度」，这句太好了。" },
      { author: "u_momo", body: "AI 图做成实物，这个思路很棒。" },
      { author: "u_tangtang", body: "好想要一个小猫图案的胸针！" },
    ],
  },
  {
    id: "p56",
    author: "u_nina",
    title: "第一次去成都漫展cos，紧张又快乐",
    body: "上周末去了成都的漫展，第一次 cos，选了一个相对简单的角色。\n准备：假发网上买的，自己修了刘海；道具用EVA板和热熔胶做，花了一周。\n现场：人超多，排队进场排了一个小时，但大家都很友好，有人来要合影的时候超开心。\n小建议：带好补妆包、充电宝，再穿一双舒服的鞋，场馆里要走很多路。",
    tags: ["动漫", "手作", "漫展"],
    coverPrompt:
      "back view of a cosplayer with a pastel colored wig holding a handmade foam prop staff in a busy convention hall, colorful banners and bright lights, vibrant, candid photography",
    aspect: "2:3",
    hoursAgo: 195,
    comments: [
      { author: "u_zhouzhou", body: "EVA板做道具，手艺人！" },
      { author: "u_momo", body: "第一次就这么完整，厉害了。" },
    ],
  },
  {
    id: "p57",
    author: "u_nina",
    circle: "film-photo",
    title: "拍立得记录生活一年，攒了200张",
    body: "去年入了一台拍立得，给自己定了个规矩：每周至少拍三张。\n一年下来攒了两百多张，贴满了工作室的一面墙。\n心得：室内光线不够一定开闪光灯，逆光基本会糊；相纸一张五六块，按快门前会多想一想，反而拍得更认真。\n现在看着那面墙，像在翻自己的一年。",
    tags: ["摄影", "拍立得", "生活记录"],
    coverPrompt:
      "wall covered with rows of instant photos pinned with tiny clips and string lights in a cozy art studio, warm light, nostalgic, film photography",
    aspect: "3:2",
    hoursAgo: 275,
    comments: [{ author: "u_laozhou", body: "相纸贵反而拍得更认真，胶片也是一个道理。" }],
  },

  // ───────────── 山山 · 昆明 ─────────────
  {
    id: "p58",
    author: "u_shanshan",
    circle: "camping-life",
    title: "带猫去露营，它比我还享受",
    body: "第一次带我家狸花「土豆」去露营，选的是阳宗海边的营地⛺\n准备：牵引绳、航空箱、猫砂盆、它熟悉的小毯子，还有最爱的冻干。\n刚到时它躲在帐篷里不出来，半小时后开始在草地上探险，晚上趴在我睡袋上看星星。\n提醒：一定要拴牵引绳，营地有狗；提前打好疫苗做好驱虫，胆小的猫别勉强。",
    tags: ["露营", "猫", "阳宗海"],
    coverPrompt:
      "tabby cat wearing a small harness sitting at the entrance of a tent by a calm lake at dusk, warm lantern light, mountains in the distance, cozy, adorable, film photography",
    aspect: "2:3",
    hoursAgo: 9,
    comments: [
      { author: "u_qiqi", body: "趴在睡袋上看星星，太治愈了。" },
      { author: "u_ajie", body: "牵引绳这条太重要了，营地狗真的多。" },
      { author: "u_anan", body: "土豆这个名字和狸花好配哈哈。" },
    ],
  },
  {
    id: "p59",
    author: "u_shanshan",
    circle: "weekend-hikers",
    title: "昆明新手轻徒步，西山这条刚刚好",
    body: "昆明的朋友想入门徒步，我最推荐西山🥾\n路线：从高峣上山，走到龙门再下到滇池边，全程8公里左右，爬升400米，慢慢走4小时。\n一路是松林和石阶，到龙门能俯瞰整个滇池。\n新手小贴士：昆明紫外线很强，帽子和防晒必带；山上补给少，带够水和午饭。\n冬天还能看到红嘴鸥在湖面上飞，很美。",
    tags: ["徒步", "新手友好", "昆明"],
    coverPrompt:
      "view from a cliffside stone path overlooking a vast blue lake, pine forest, seagulls flying over the water, clear sky, bright daylight, landscape photography, vibrant",
    aspect: "3:2",
    hoursAgo: 60,
    comments: [
      {
        author: "u_ajie",
        body: "龙门俯瞰滇池那个角度我也拍过，绝美。",
        replies: [{ author: "u_shanshan", body: "下次来昆明带你走高峣那条小路！" }],
      },
      { author: "u_leo", body: "爬升400米新手友好，加入我的清单。" },
    ],
  },
  {
    id: "p60",
    author: "u_shanshan",
    circle: "camping-life",
    title: "玉龙雪山脚下露营，凌晨看到了银河",
    body: "上周和朋友在玉龙雪山附近找了一个营地露营。\n海拔2800米，夜里降到零下2度，我们带了-10度的羽绒睡袋，再加暖宝宝才睡得安稳。\n凌晨三点起来上厕所，抬头看到银河横在雪山上方，那一刻真的屏住了呼吸。\n高海拔露营提醒：提前一天到丽江适应，别剧烈运动，备好氧气瓶。",
    tags: ["露营", "旅行", "玉龙雪山", "星空"],
    coverPrompt:
      "milky way arching over a snow capped mountain at night, a glowing tent on an alpine meadow in the foreground, starry sky, long exposure, cinematic landscape photography",
    aspect: "2:3",
    hoursAgo: 155,
    comments: [
      { author: "u_ajie", body: "银河横在雪山上方，羡慕哭了。" },
      {
        author: "u_yuer",
        body: "求拍星空的参数！",
        replies: [
          { author: "u_shanshan", body: "相机上三脚架，ISO 3200、f/2.8、曝光15秒，记得关掉防抖。" },
        ],
      },
    ],
  },
  {
    id: "p61",
    author: "u_shanshan",
    circle: "cat-paradise",
    title: "养猫家庭别乱养植物！安全清单",
    body: "养猫又爱植物的朋友注意，很多常见植物对猫有毒🐱\n危险：百合（全株剧毒，花粉都不行）、龟背竹、绿萝、芦荟、郁金香。\n相对安全：猫草、吊兰、波士顿蕨、竹芋、迷迭香。\n我家的做法：有毒的全部挂高或者送人，地面只放猫草和吊兰。\n如果发现猫咪啃了植物后呕吐、流口水，赶紧带去医院，别自己处理。",
    tags: ["猫", "植物", "养猫安全"],
    coverPrompt:
      "curious cat sniffing a pot of fresh cat grass on a sunny windowsill, spider plants and ferns around, bright home interior, soft natural light, cute, lifestyle photography",
    aspect: "1:1",
    hoursAgo: 38,
    comments: [
      { author: "u_qiqi", body: "百合真的太危险了，朋友家的猫就是啃了百合进的医院。" },
      {
        author: "u_xiaolu",
        body: "原来绿萝也有毒！朋友养猫，我得提醒她。",
        replies: [{ author: "u_shanshan", body: "挂高一点就好，别让猫够到～" }],
      },
      { author: "u_anan", body: "竹芋和吊兰我都有，放心了。" },
    ],
  },

  // ───────────── 周周 · 西安 ─────────────
  {
    id: "p62",
    author: "u_zhouzhou",
    circle: "board-game-night",
    title: "西安桌游局招人｜每周五晚小寨",
    body: "在小寨附近的一家桌游店组了个固定局，每周五晚上7点🎲\n现在固定5个人，想再招3个，凑一桌阿瓦隆或者狼人杀。\n类型以聚会类为主，偶尔开一局璀璨宝石或者卡坦岛。\n店里周五晚场人均35，饮料无限续杯。\n新手完全没关系，规则我来讲，主打一个开心，输了不许甩锅哈哈。",
    tags: ["桌游", "西安", "找搭子"],
    coverPrompt:
      "friends hands around a board game table at night in a cozy game cafe, cards, dice and colorful tokens, warm string lights, playful vibe, lifestyle photography",
    aspect: "3:2",
    hoursAgo: 14,
    comments: [
      { author: "u_dashu", body: "可惜在成都，不然一定来。" },
      { author: "u_momo", body: "「规则我来讲」，这种组局人最珍贵了。" },
      {
        author: "u_kevin",
        body: "卡坦岛！可以远程参加吗哈哈",
        replies: [{ author: "u_zhouzhou", body: "可以开线上版，周末我建房间！" }],
      },
    ],
  },
  {
    id: "p63",
    author: "u_zhouzhou",
    circle: "board-game-night",
    title: "画风超可爱的4款日系桌游",
    body: "动漫党+桌游党，挑桌游也很看画风，推荐几款可爱又好玩的：\n1. 花火（2-5人）：合作类，大家一起放烟花，规则有点烧脑。\n2. 情书（2-4人）：只有16张牌，十分钟一局，日本设计师的作品。\n3. 小镇骰子（2-4人）：经营小镇，画风萌到犯规。\n4. 炸弹猫（2-5人）：猫咪卡牌，节奏快，笑点密集。\n周末约上同好，边玩边聊新番，快乐加倍。",
    tags: ["桌游", "动漫", "日系"],
    coverPrompt:
      "cute pastel board game cards and tiny wooden town buildings with dice spread on a table, kawaii style, top view, soft light, cute illustration, pastel colors",
    aspect: "1:1",
    hoursAgo: 180,
    comments: [
      { author: "u_dashu", body: "花火真的是合作游戏里的神作。" },
      { author: "u_nina", body: "小镇骰子的画风确实可爱。" },
      { author: "u_qiqi", body: "炸弹猫！猫奴必玩。" },
    ],
  },
  {
    id: "p64",
    author: "u_zhouzhou",
    circle: "code-night",
    title: "写了个桌游计分器，再也不用纸笔了",
    body: "每次桌游局都有人算错分，干脆自己写了个计分小工具💻\n功能：多人计分、回合记录、撤销上一步、自动排名。\n技术：Vue3 + Vite，纯前端，数据存在本地，手机打开网页就能用。\n写了两个晚上，最难的是「撤销」，最后用一个操作栈搞定。\n上周五在桌游局试用，大家都说好用，下一步加骰子模拟。",
    tags: ["编程", "桌游", "前端"],
    coverPrompt:
      "smartphone lying on a board game table with a screen glowing in colorful abstract bars and circles, dice, cards and meeples scattered around it, warm evening light, 3d render, vibrant",
    aspect: "3:2",
    hoursAgo: 78,
    comments: [
      { author: "u_kevin", body: "操作栈做撤销，经典方案。" },
      {
        author: "u_dashu",
        body: "我要用！求链接。",
        replies: [{ author: "u_zhouzhou", body: "整理好发你～" }],
      },
      { author: "u_momo", body: "可以加个 PWA，离线也能用。" },
    ],
  },
];
