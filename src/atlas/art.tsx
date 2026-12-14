import { useId } from "react";

/** Flat, original character illustrations drawn as SVG. Decorative only. */

type Shape = "circle" | "triangle" | "half";
type HairStyle = "short" | "bun" | "long" | "cap" | "curly";

interface FigureProps {
  shape: Shape;
  bg: string;
  skin: string;
  hair: string;
  shirt: string;
  hairStyle: HairStyle;
  size?: number;
  className?: string;
}

function Hair({ style, color }: { style: HairStyle; color: string }) {
  switch (style) {
    case "bun":
      return <g fill={color}><circle cx="60" cy="30" r="9" /><path d="M39 56c0-17 9-26 21-26s21 9 21 26c-6-8-14-12-21-12s-15 4-21 12Z" /></g>;
    case "long":
      return <g fill={color}><path d="M38 58c-2-22 9-32 22-32s24 10 22 32l3 30H35l3-30Z" /></g>;
    case "cap":
      return <g><path d="M39 52c0-15 9-24 21-24s21 9 21 24H39Z" fill={color} /><rect x="36" y="49" width="46" height="6" rx="3" fill={color} /><rect x="62" y="49" width="30" height="6" rx="3" fill={color} /></g>;
    case "curly":
      return <g fill={color}><circle cx="42" cy="44" r="9" /><circle cx="52" cy="35" r="10" /><circle cx="66" cy="35" r="10" /><circle cx="78" cy="44" r="9" /><circle cx="60" cy="40" r="12" /></g>;
    default:
      return <path d="M39 56c-1-18 8-28 21-28s22 10 21 28c-3-9-10-14-21-14s-18 5-21 14Z" fill={color} />;
  }
}

export function Figure({ shape, bg, skin, hair, shirt, hairStyle, size = 120, className }: FigureProps) {
  const id = useId();
  const clip = `fig-${id.replace(/:/g, "")}`;
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 120 120" role="presentation" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id={clip}>
          {shape === "circle" && <circle cx="60" cy="60" r="58" />}
          {shape === "triangle" && <path d="M60 6 114 112H6Z" strokeLinejoin="round" />}
          {shape === "half" && <path d="M2 118V62a58 58 0 0 1 116 0v56Z" />}
        </clipPath>
      </defs>
      {shape === "circle" && <circle cx="60" cy="60" r="58" fill={bg} />}
      {shape === "triangle" && <path d="M60 6 114 112H6Z" fill={bg} stroke={bg} strokeWidth="8" strokeLinejoin="round" />}
      {shape === "half" && <path d="M2 118V62a58 58 0 0 1 116 0v56Z" fill={bg} />}
      <g clipPath={`url(#${clip})`}>
        <path d="M22 130c0-27 17-36 38-36s38 9 38 36Z" fill={shirt} />
        <rect x="53" y="72" width="14" height="22" rx="6" fill={skin} />
        {hairStyle === "long" && <Hair style="long" color={hair} />}
        <circle cx="60" cy="58" r="20" fill={skin} />
        {hairStyle !== "long" && <Hair style={hairStyle} color={hair} />}
        {hairStyle === "long" && <path d="M40 54c3-10 10-14 20-14s17 4 20 14c-6-5-12-7-20-7s-14 2-20 7Z" fill={hair} />}
        <circle cx="53" cy="60" r="2" fill="#1a1a1a" />
        <circle cx="67" cy="60" r="2" fill="#1a1a1a" />
        <path d="M54 68c3 3 9 3 12 0" stroke="#1a1a1a" strokeWidth="2" strokeLinecap="round" fill="none" />
      </g>
    </svg>
  );
}

export const FIGURES: FigureProps[] = [
  { shape: "circle", bg: "#ff5a36", skin: "#f1b58b", hair: "#1c1c1c", shirt: "#ffd84d", hairStyle: "short" },
  { shape: "triangle", bg: "#22c3ff", skin: "#c98a5e", hair: "#1c1c1c", shirt: "#ffffff", hairStyle: "cap" },
  { shape: "triangle", bg: "#ffd84d", skin: "#e8b48c", hair: "#2b2b2b", shirt: "#7a3cff", hairStyle: "bun" },
  { shape: "half", bg: "#8b3cff", skin: "#a8704a", hair: "#111111", shirt: "#ff5a36", hairStyle: "curly" },
];

/** Atlas mark: three flat shapes forming a compass-like glyph. */
export function AtlasMark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <circle cx="9" cy="23" r="7" fill="#ff5a36" />
      <path d="M16 3 28 24H4Z" fill="#8b3cff" opacity=".92" />
      <rect x="17" y="17" width="11" height="11" rx="3" fill="#ffd84d" />
    </svg>
  );
}

export function Sparkle({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 40 40" aria-hidden="true" focusable="false">
      <path d="M20 2c1 10 8 17 18 18-10 1-17 8-18 18-1-10-8-17-18-18C12 19 19 12 20 2Z" fill="currentColor" />
    </svg>
  );
}
