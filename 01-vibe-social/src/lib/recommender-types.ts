export type WhyKind = "interest" | "similar" | "following" | "circle" | "trending" | "explore" | "fresh";

export interface Why {
  kind: WhyKind;
  label: string;
  similarity: number;
}
