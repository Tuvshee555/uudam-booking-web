/** Line drawings for «Аяллын заавар»: ink outlines with the logo's gold, readable on paper and on the dark theme. */

type ArtProps = { className?: string };
const line = { fill: "none", stroke: "currentColor", strokeWidth: 3, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const gold = "hsl(var(--uudam-gold))";

/** The big case. `fill` (0–1) is how full it is; the gold rises inside it. */
export function SuitcaseArt({ className, fill = 0, label }: ArtProps & { fill?: number; label?: string }) {
  return (
    <svg viewBox="0 0 120 150" className={className} aria-hidden="true">
      <path {...line} d="M44 34V12a5 5 0 0 1 5-5h22a5 5 0 0 1 5 5v22" />
      <rect x="16" y="34" width="88" height="100" rx="13" fill="hsl(var(--card))" />
      <g style={{ clipPath: "inset(0 round 11px)" }}>
        <rect x="18" y="36" width="84" height="96" fill="none" />
        <rect
          x="18" y="36" width="84" height="96" fill={gold}
          className="transition-transform duration-500 ease-out motion-reduce:transition-none"
          style={{ transformBox: "fill-box", transformOrigin: "bottom", transform: `scaleY(${fill})` }}
        />
      </g>
      <rect {...line} x="16" y="34" width="88" height="100" rx="13" />
      <path {...line} d="M34 34v100M86 34v100" strokeWidth={2} opacity={0.45} />
      <path {...line} d="M32 134v8M88 134v8" strokeWidth={6} />
      {label && (
        <>
          <rect x="29" y="65" width="62" height="36" rx="7" fill={gold} />
          <text x="60" y="89.5" textAnchor="middle" fontSize="19" fontWeight="700" fill="hsl(211 58% 12%)">{label}</text>
        </>
      )}
    </svg>
  );
}

/** The bag that stays with the traveller. */
export function BackpackArt({ className, label }: ArtProps & { label?: string }) {
  return (
    <svg viewBox="0 0 120 150" className={className} aria-hidden="true">
      <path {...line} d="M46 46V36a14 14 0 0 1 28 0v10" />
      <path d="M26 74a28 28 0 0 1 28-28h12a28 28 0 0 1 28 28v54a11 11 0 0 1-11 11H37a11 11 0 0 1-11-11Z" fill="hsl(var(--card))" />
      <path {...line} d="M26 74a28 28 0 0 1 28-28h12a28 28 0 0 1 28 28v54a11 11 0 0 1-11 11H37a11 11 0 0 1-11-11Z" />
      <path {...line} d="M26 88h-5a7 7 0 0 0-7 7v26a7 7 0 0 0 7 7h5M94 88h5a7 7 0 0 1 7 7v26a7 7 0 0 1-7 7h-5" />
      <path {...line} d="M46 62h28" strokeWidth={2} opacity={0.45} />
      {label && (
        <>
          <rect x="35" y="78" width="50" height="36" rx="7" fill={gold} />
          <text x="60" y="102.5" textAnchor="middle" fontSize="19" fontWeight="700" fill="hsl(211 58% 12%)">{label}</text>
        </>
      )}
    </svg>
  );
}

/** A passport on the navy panel, with the one thing to look at written on it. */
export function PassportArt({ className }: ArtProps) {
  return (
    <svg viewBox="0 0 132 160" className={className} aria-hidden="true">
      <g transform="rotate(7 66 80)">
        <rect x="22" y="14" width="92" height="130" rx="9" fill="hsl(40 38% 92%)" />
        <rect x="16" y="16" width="92" height="130" rx="9" fill={gold} />
        <g fill="none" stroke="hsl(211 58% 14%)" strokeWidth="2.4" strokeLinecap="round">
          <circle cx="62" cy="58" r="19" />
          <ellipse cx="62" cy="58" rx="8" ry="19" />
          <path d="M43 58h38" />
        </g>
        <text x="62" y="107" textAnchor="middle" fontSize="20" fontWeight="700" fill="hsl(211 58% 12%)">6+ сар</text>
        <text x="62" y="125" textAnchor="middle" fontSize="11.5" fontWeight="600" fill="hsl(211 58% 12%)">хүчинтэй</text>
      </g>
    </svg>
  );
}
