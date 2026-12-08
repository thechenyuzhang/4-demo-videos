package seed

import "campusbite/api/internal/domain"

type ch = domain.OptionChoice

// optionPresets are reusable customisation groups referenced by catalog.json.
var optionPresets = map[string]domain.OptionGroup{
	"spicy": {Name: "辣度", Type: "single", Required: true, Default: "微辣",
		Choices: []ch{{Name: "不辣"}, {Name: "微辣"}, {Name: "中辣"}, {Name: "特辣"}}},
	"spicy_hot": {Name: "辣度", Type: "single", Required: true, Default: "中辣",
		Choices: []ch{{Name: "微辣"}, {Name: "中辣"}, {Name: "特辣"}, {Name: "变态辣"}}},
	"chili_oil": {Name: "辣子", Type: "single", Required: true, Default: "正常辣",
		Choices: []ch{{Name: "不加辣"}, {Name: "少辣"}, {Name: "正常辣"}, {Name: "多辣"}}},
	"size_big3": {Name: "规格", Type: "single", Required: true, Default: "标准",
		Choices: []ch{{Name: "标准"}, {Name: "大份", PriceCents: 300}}},
	"size_big6": {Name: "规格", Type: "single", Required: true, Default: "标准",
		Choices: []ch{{Name: "标准"}, {Name: "大份", PriceCents: 600}}},
	"rice": {Name: "加料", Type: "multi", Max: 2,
		Choices: []ch{{Name: "加米饭", PriceCents: 150}, {Name: "加煎蛋", PriceCents: 200}}},
	"rice_extras": {Name: "加料", Type: "multi", Max: 3,
		Choices: []ch{{Name: "加米饭", PriceCents: 150}, {Name: "加煎蛋", PriceCents: 200}, {Name: "加肉", PriceCents: 500}}},
	"noodle_shape": {Name: "面型", Type: "single", Required: true, Default: "二细",
		Choices: []ch{{Name: "毛细"}, {Name: "二细"}, {Name: "三细"}, {Name: "韭叶"}, {Name: "宽面"}}},
	"noodle_extras": {Name: "加料", Type: "multi", Max: 3,
		Choices: []ch{{Name: "加面", PriceCents: 200}, {Name: "加卤蛋", PriceCents: 200}, {Name: "加牛肉", PriceCents: 600}, {Name: "加青菜", PriceCents: 100}}},
	"dumpling_count": {Name: "规格", Type: "single", Required: true, Default: "12 只",
		Choices: []ch{{Name: "12 只"}, {Name: "18 只", PriceCents: 600}}},
	"skewer_count": {Name: "规格", Type: "single", Required: true, Default: "5 串",
		Choices: []ch{{Name: "5 串"}, {Name: "10 串", PriceCents: 1400}}},
	"dressing": {Name: "酱汁", Type: "single", Required: true, Default: "油醋汁",
		Choices: []ch{{Name: "油醋汁"}, {Name: "和风芝麻酱"}, {Name: "千岛酱"}, {Name: "低脂酸奶酱"}}},
	"protein": {Name: "加料", Type: "multi", Max: 2,
		Choices: []ch{{Name: "加鸡胸", PriceCents: 600}, {Name: "加牛油果", PriceCents: 500}, {Name: "加溏心蛋", PriceCents: 300}}},
	"cup": {Name: "规格", Type: "single", Required: true, Default: "中杯",
		Choices: []ch{{Name: "中杯"}, {Name: "大杯", PriceCents: 300}}},
	"sugar": {Name: "甜度", Type: "single", Required: true, Default: "五分糖",
		Choices: []ch{{Name: "全糖"}, {Name: "七分糖"}, {Name: "五分糖"}, {Name: "三分糖"}, {Name: "不另外加糖"}}},
	"ice": {Name: "温度", Type: "single", Required: true, Default: "少冰",
		Choices: []ch{{Name: "正常冰"}, {Name: "少冰"}, {Name: "去冰"}, {Name: "温热"}}},
	"toppings": {Name: "小料", Type: "multi", Max: 3,
		Choices: []ch{{Name: "珍珠", PriceCents: 200}, {Name: "椰果", PriceCents: 200}, {Name: "布丁", PriceCents: 300}, {Name: "芋圆", PriceCents: 300}}},
	"coffee_temp": {Name: "温度", Type: "single", Required: true, Default: "冰",
		Choices: []ch{{Name: "冰"}, {Name: "热"}}},
	"shot": {Name: "浓缩", Type: "multi", Max: 1,
		Choices: []ch{{Name: "加一份浓缩", PriceCents: 400}}},
}

var students = []struct{ name, college, avatar string }{
	{"王子涵", "经济管理学院", "🐱"}, {"李思雨", "外国语学院", "🐰"}, {"陈浩然", "机械工程学院", "🐯"}, {"刘欣怡", "新闻传播学院", "🦊"},
	{"杨梓轩", "计算机学院", "🐼"}, {"赵雨桐", "生命科学学院", "🐨"}, {"黄俊杰", "数学科学学院", "🦁"}, {"周佳怡", "建筑学院", "🐧"},
	{"吴宇航", "计算机学院", "🐻"}, {"徐诗琪", "外国语学院", "🐱"}, {"孙博文", "经济管理学院", "🐶"}, {"马语嫣", "新闻传播学院", "🐰"},
	{"朱天宇", "机械工程学院", "🐯"}, {"胡可欣", "生命科学学院", "🦊"}, {"郭子豪", "数学科学学院", "🐸"}, {"何雨萱", "建筑学院", "🐼"},
	{"高明轩", "计算机学院", "🐻"}, {"林梦瑶", "外国语学院", "🐨"}, {"罗嘉懿", "经济管理学院", "🐧"}, {"郑浩宇", "机械工程学院", "🦁"},
	{"梁晓彤", "新闻传播学院", "🐱"}, {"谢一凡", "数学科学学院", "🐶"}, {"宋雅琪", "生命科学学院", "🐰"}, {"唐子墨", "建筑学院", "🐯"},
	{"许安然", "计算机学院", "🦊"}, {"韩沐阳", "经济管理学院", "🐸"}, {"冯若曦", "外国语学院", "🐼"}, {"邓俊熙", "机械工程学院", "🐻"},
	{"曹欣妍", "新闻传播学院", "🐨"}, {"彭思远", "数学科学学院", "🐧"},
}

var merchantStaff = map[string]string{
	"chuanxiang": "川湘窗口 · 王师傅",
	"mianshi":    "面食坊 · 马师傅",
	"qingzhen":   "清真餐厅 · 艾力店长",
	"greenbowl":  "Green Bowl · Lily",
	"siplab":     "Sip Lab · 阿杰",
	"shenye":     "深夜食堂 · 老周",
}

var positiveTags = []string{"味道赞", "分量足", "出餐快", "包装好", "性价比高", "食材新鲜", "辣度刚好"}
var negativeTags = []string{"偏咸", "偏油", "等太久"}

var reviewTexts = map[string][]string{
	"canteen": {
		"锅气很足，辣得过瘾，米饭不够吃！", "午高峰也出餐很快，预约取餐太方便了", "宫保鸡丁花生很脆，下次还点",
		"麻辣香锅料很多，一个人吃到撑", "比堂食排队快多了，到窗口直接拿", "番茄炒蛋酸甜刚好，适合不吃辣的室友",
		"今天稍微有点咸，但分量很足", "师傅手艺稳定，期末周续命全靠它",
	},
	"noodles": {
		"拉面很劲道，汤头清鲜，牛肉给得大方", "早八前点一碗，到了刚好出锅", "油泼面香迷糊了！", "小笼包汤汁很多，小心烫嘴",
		"红烧牛肉面的牛肉是真的大块", "汤可以续这点太良心了", "葱油拌面简单但是好吃，性价比之王",
	},
	"halal": {
		"大盘鸡分量足，两个人吃都够", "羊肉泡馍汤很浓，冬天来一碗太幸福了", "手抓饭的羊肉很嫩，一点不膻",
		"炒米粉真的很辣，爱了", "烤包子皮很酥，肉馅多汁", "老酸奶解辣一绝",
	},
	"light": {
		"健身期的救星，鸡胸一点都不柴", "沙拉很新鲜，酱汁换成酸奶酱也好吃", "波奇饭三文鱼给得很多",
		"期末在图书馆点，下楼就能取", "低卡又能吃饱，推荐牛油果鸡胸", "荞麦面很清爽，夏天必点",
	},
	"drinks": {
		"珍珠Q弹，五分糖刚刚好", "生椰拿铁是自习室续命水", "杨枝甘露料超多！", "柠檬茶很香，捶得很到位",
		"芝士葡萄的奶盖咸甜刚好", "第二杯半价和室友一起喝太划算了", "美式不酸，豆子不错",
	},
	"bbq": {
		"羊肉串肥瘦相间，孜然味很足", "熬夜赶 DDL 的快乐源泉", "锡纸花甲粉蒜香浓郁，汤汁拌粉绝了",
		"烤茄子蒜蓉超级多", "宿舍四个人一起点，下楼就取到了", "烤冷面酸甜口，小时候的味道",
	},
}

var replyTexts = []string{
	"谢谢同学的认可～我们会继续保持，欢迎常来！", "感谢好评！下次来报暗号「食刻」送小菜一份 😄",
	"收到反馈啦，后厨会注意口味的稳定，期待你再来～", "谢谢支持！高峰期我们会再加一位师傅，争取出餐更快。",
	"感谢你的耐心等待，下次帮你优先出餐！",
}

var rejectReasons = []string{"食材已售完", "高峰期出餐能力不足", "本窗口即将打烊"}
