/** Canonical interest taxonomy shared by onboarding, recommender, radar chart and seed data. */

export const RADAR_DIMENSIONS = [
  { key: "outdoor", label: "户外运动" },
  { key: "art", label: "艺术创作" },
  { key: "tech", label: "科技数码" },
  { key: "life", label: "生活方式" },
  { key: "food", label: "美食饮品" },
  { key: "fun", label: "文娱爱好" },
] as const;

export type RadarKey = (typeof RADAR_DIMENSIONS)[number]["key"];

export interface Interest {
  name: string;
  emoji: string;
  dim: RadarKey;
  /** Tailwind-friendly hue used for sticker chips. */
  hue: number;
}

export const INTERESTS: Interest[] = [
  { name: "摄影", emoji: "📷", dim: "art", hue: 265 },
  { name: "徒步", emoji: "🥾", dim: "outdoor", hue: 140 },
  { name: "咖啡", emoji: "☕", dim: "food", hue: 30 },
  { name: "桌游", emoji: "🎲", dim: "fun", hue: 350 },
  { name: "编程", emoji: "💻", dim: "tech", hue: 215 },
  { name: "AI 绘画", emoji: "🎨", dim: "tech", hue: 290 },
  { name: "独立音乐", emoji: "🎸", dim: "fun", hue: 320 },
  { name: "电影", emoji: "🎬", dim: "fun", hue: 10 },
  { name: "健身", emoji: "💪", dim: "outdoor", hue: 20 },
  { name: "猫", emoji: "🐱", dim: "life", hue: 40 },
  { name: "旅行", emoji: "✈️", dim: "outdoor", hue: 195 },
  { name: "美食", emoji: "🍜", dim: "food", hue: 15 },
  { name: "露营", emoji: "⛺", dim: "outdoor", hue: 100 },
  { name: "手作", emoji: "🧶", dim: "art", hue: 330 },
  { name: "阅读", emoji: "📚", dim: "fun", hue: 250 },
  { name: "烘焙", emoji: "🧁", dim: "food", hue: 345 },
  { name: "城市漫步", emoji: "🚶", dim: "life", hue: 180 },
  { name: "植物", emoji: "🌿", dim: "life", hue: 120 },
  { name: "滑板", emoji: "🛹", dim: "outdoor", hue: 45 },
  { name: "动漫", emoji: "🍥", dim: "fun", hue: 300 },
  { name: "播客", emoji: "🎧", dim: "fun", hue: 230 },
  { name: "数码", emoji: "📱", dim: "tech", hue: 205 },
  { name: "穿搭", emoji: "👟", dim: "life", hue: 0 },
  { name: "瑜伽", emoji: "🧘", dim: "outdoor", hue: 160 },
];

export const INTEREST_NAMES = INTERESTS.map((i) => i.name);
const byName = new Map(INTERESTS.map((i) => [i.name, i]));

export function interestOf(name: string): Interest | undefined {
  return byName.get(name.replace(/^#/, ""));
}

export function emojiFor(tag: string): string {
  return interestOf(tag)?.emoji ?? "✨";
}
