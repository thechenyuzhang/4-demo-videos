"use client";

import { motion } from "motion/react";

/** Animated SVG radar chart of the user's interest dimensions. */
export function InterestRadar({ data, size = 260 }: { data: { key: string; label: string; value: number }[]; size?: number }) {
  const cx = size / 2;
  const cy = size / 2;
  const R = size / 2 - 38;
  const n = data.length;
  const pt = (i: number, r: number) => {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as const;
  };
  const poly = (r: (i: number) => number) => data.map((_, i) => pt(i, r(i)).join(",")).join(" ");
  return (
    <svg viewBox={`0 0 ${size} ${size + 18}`} className="w-full max-w-[300px] overflow-visible" data-demo="interest-radar">
      <defs>
        <linearGradient id="radar-fill" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FF3D7F" stopOpacity="0.55" />
          <stop offset="55%" stopColor="#FF8A3D" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#7C5CFF" stopOpacity="0.55" />
        </linearGradient>
      </defs>
      {[0.25, 0.5, 0.75, 1].map((f) => (
        <polygon key={f} points={poly(() => R * f)} fill={f === 1 ? "#FFFFFF" : "none"} stroke="#EAE5DD" strokeWidth={1} />
      ))}
      {data.map((_, i) => {
        const [x, y] = pt(i, R);
        return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="#EAE5DD" strokeWidth={1} />;
      })}
      <motion.polygon
        points={poly((i) => R * data[i].value)}
        fill="url(#radar-fill)"
        stroke="#FF3D7F"
        strokeWidth={2}
        strokeLinejoin="round"
        initial={{ scale: 0, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        style={{ transformOrigin: `${cx}px ${cy}px` }}
        transition={{ type: "spring", stiffness: 120, damping: 14, delay: 0.15 }}
      />
      {data.map((d, i) => {
        const [x, y] = pt(i, R * d.value);
        return <motion.circle key={d.key} cx={x} cy={y} r={3.5} fill="#fff" stroke="#7C5CFF" strokeWidth={2} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 + i * 0.05 }} />;
      })}
      {data.map((d, i) => {
        const [x, y] = pt(i, R + 22);
        return (
          <text key={d.key} x={x} y={y} textAnchor="middle" dominantBaseline="middle" className="fill-ink text-[11px] font-bold">
            {d.label}
            <tspan x={x} dy={13} className="fill-ink-faint text-[9.5px] font-semibold">
              {Math.round(d.value * 100)}
            </tspan>
          </text>
        );
      })}
    </svg>
  );
}
