import { useId } from "react";
import { cn } from "@/lib/utils";

type PhoenixMarkProps = {
  className?: string;
  /** Mask the mark with print layer lines (off for tiny sizes). */
  layered?: boolean;
  title?: string;
};

// A rising phoenix: flame wings, crest, and a tail of three tongues of fire.
// Gold at the top cooling into ember at the bottom.
export const PHOENIX_PATHS = [
  // left wing
  "M30 30 C24 22 14 16 6 8 C10 18 12 24 18 30 C13 29 9 27 6 24 C10 32 18 36 28 37 Z",
  // right wing
  "M34 30 C40 22 50 16 58 8 C54 18 52 24 46 30 C51 29 55 27 58 24 C54 32 46 36 36 37 Z",
  // body
  "M32 17 C35 17 36 20 35 24 C37 30 37 38 34 44 L32 48 L30 44 C27 38 27 30 29 24 C28 20 29 17 32 17 Z",
  // crest
  "M32 17 C31 13 33 10 36 8 C35 11 35 13 34 15 Z",
  // tail flames
  "M31 46 C27 51 24 55 22 61 C27 57 30 54 32 50 C34 54 37 57 42 61 C40 55 37 51 33 46 Z",
  "M32 49 C31 54 31 58 32 62 C33 58 33 54 32 49 Z",
];

export function PhoenixMark({ className, layered = true, title = "Fenix 3D" }: PhoenixMarkProps) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 64 64" role="img" aria-label={title} className={cn("shrink-0", className)}>
      <defs>
        <linearGradient id={`${id}-fire`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--gold-light)" />
          <stop offset="55%" stopColor="var(--primary)" />
          <stop offset="100%" stopColor="var(--ember)" />
        </linearGradient>
        {layered && (
          <pattern id={`${id}-layers`} width="64" height="2.4" patternUnits="userSpaceOnUse">
            <rect width="64" height="1.8" fill="white" />
          </pattern>
        )}
        {layered && (
          <mask id={`${id}-mask`}>
            <rect width="64" height="64" fill={`url(#${id}-layers)`} />
          </mask>
        )}
      </defs>
      <g fill={`url(#${id}-fire)`} mask={layered ? `url(#${id}-mask)` : undefined}>
        {PHOENIX_PATHS.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
    </svg>
  );
}
