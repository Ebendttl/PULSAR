import { useId } from "react";
import { signature } from "../lib/art.ts";

interface PassArtProps {
  seed: string;
  edition?: number;
  label?: string;
  className?: string;
}

/** Generative pulsar rendered as SVG, unique to `seed` (a drop or pass ID). */
export function PassArt({ seed, edition, label, className }: PassArtProps) {
  const s = signature(seed);
  const uid = useId().replace(/:/g, "");
  const ringStep = 34 / s.rings;

  return (
    <svg viewBox="0 0 100 100" className={className} role="img" aria-label={label ?? "Generative pulse signature"}>
      <defs>
        <radialGradient id={`bg${uid}`} cx="50%" cy="50%" r="75%">
          <stop offset="0%" stopColor={s.deep} />
          <stop offset="100%" stopColor="#060607" />
        </radialGradient>
        <radialGradient id={`core${uid}`}>
          <stop offset="0%" stopColor="#fff" />
          <stop offset="35%" stopColor={s.secondary} />
          <stop offset="100%" stopColor={s.primary} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`beam${uid}`} x1="0" x2="1">
          <stop offset="0%" stopColor={s.primary} stopOpacity="0.95" />
          <stop offset="100%" stopColor={s.primary} stopOpacity="0" />
        </linearGradient>
      </defs>

      <rect width="100" height="100" fill={`url(#bg${uid})`} />
      {s.stars.map((star, i) => (
        <circle key={i} cx={star.x} cy={star.y} r={star.r} fill="#f2efe8" opacity={star.o} />
      ))}

      {Array.from({ length: s.rings }, (_, i) => (
        <ellipse
          key={i}
          cx="50"
          cy="50"
          rx={10 + ringStep * (i + 1)}
          ry={(10 + ringStep * (i + 1)) * (0.42 + s.wobble * 0.25)}
          fill="none"
          stroke={i % 2 ? s.secondary : s.primary}
          strokeOpacity={0.5 - i * 0.06}
          strokeWidth={0.35}
          transform={`rotate(${s.beamAngle + 90} 50 50)`}
        />
      ))}

      <g transform={`rotate(${s.beamAngle} 50 50)`}>
        <path d={`M50 50 L100 ${50 - s.beamWidth} L100 ${50 + s.beamWidth} Z`} fill={`url(#beam${uid})`} />
        <path
          d={`M50 50 L0 ${50 - s.beamWidth} L0 ${50 + s.beamWidth} Z`}
          fill={`url(#beam${uid})`}
          transform="rotate(180 50 50)"
          opacity="0.55"
        />
      </g>

      <circle cx="50" cy="50" r="16" fill={`url(#core${uid})`} />
      <circle cx="50" cy="50" r="3.2" fill="#fff" />

      {edition !== undefined && (
        <text x="6" y="94" fill="#f2efe8" opacity="0.8" fontFamily="JetBrains Mono, monospace" fontSize="5">
          #{String(edition).padStart(3, "0")}
        </text>
      )}
    </svg>
  );
}
