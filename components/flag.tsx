/**
 * דגלים מתנופפים — SVG בלבד, בלי JS.
 * הדגל מחולק לרצועות אנכיות שזזות בגל עם הפרש פאזה, ועל כל רצועה צל/אור שמתחלפים
 * באותו קצב — כך נוצרים קפלים במראה תלת־ממדי. עם "הפחתת תנועה" הדגל נשאר סטטי.
 */

const W = 220;
const H = 160;
const SLICES = 16; // 16 רצועות (במקום 22): גל חלק כמעט באותה מידה, ופחות שכבות בזיכרון
const SW = W / SLICES;

/** דגל מתנופף על תורן מוזהב. id ייחודי לכל דגל; delay מזיז את הגל כדי שהדגלים לא יזוזו בדיוק יחד */
function WavingFlag({ id, delay = 0, className = "", children }: { id: string; delay?: number; className?: string; children: React.ReactNode }) {
  return (
    <span dir="ltr" className={`flag-3d inline-flex items-center ${className}`} aria-hidden>
      {/* תורן מוזהב */}
      <svg viewBox="0 0 6 60" className="h-full w-auto shrink-0 drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]">
        <defs>
          <linearGradient id={`${id}-pole`} x1="0" x2="1">
            <stop offset="0" stopColor="#a87a12" />
            <stop offset="0.45" stopColor="#ffe48a" />
            <stop offset="1" stopColor="#9a6c0c" />
          </linearGradient>
        </defs>
        <rect x="1.5" y="4" width="3" height="56" rx="1.5" fill={`url(#${id}-pole)`} />
        <circle cx="3" cy="3.5" r="3" fill={`url(#${id}-pole)`} />
      </svg>

      {/* הבד: רצועות HTML (לא קבוצות SVG) — כך תנועת הגל רצה בכרטיס הגרפי, בלי ציור מחדש בכל פריים.
          כל רצועה מציגה את אותו ציור (symbol אחד) בהיסט שלה, וזזה למעלה ולמטה עם הפרש פאזה */}
      <span className="flag-cloth relative -ms-px h-[78%]" style={{ aspectRatio: `${W} / ${H + 24}` }}>
        <svg width="0" height="0" className="absolute" aria-hidden>
          <defs>
            <symbol id={`${id}-face`} viewBox={`0 0 ${W} ${H}`}>{children}</symbol>
          </defs>
        </svg>
        {Array.from({ length: SLICES }, (_, i) => {
          const t = i / (SLICES - 1); // 0 ליד התורן → 1 בקצה
          void t;
          const delayS = `${(-i * 0.09 - delay).toFixed(2)}s`;
          const style = {
            animationName: `flag-wave-${i}`,
            animationDelay: delayS,
            left: `${(i * 100) / SLICES}%`,
            width: `calc(${100 / SLICES}% + 0.6px)`,
          } as React.CSSProperties;
          return (
            <span key={i} className="flag-slice absolute inset-y-0 overflow-hidden" style={style}>
              <svg viewBox={`0 -12 ${W} ${H + 24}`} className="absolute top-0 h-full" style={{ width: `${SLICES * 100}%`, left: `${-i * 100}%` }} aria-hidden>
                <use href={`#${id}-face`} x="0" y="0" width={W} height={H} />
              </svg>
            </span>
          );
        })}
      </span>
    </span>
  );
}

// מגן דוד: שני משולשים במרכז הדגל
const STAR_R = 30;
const tri = (rot: number) =>
  [0, 1, 2]
    .map((k) => {
      const a = ((rot + k * 120) * Math.PI) / 180;
      return `${(W / 2 + STAR_R * Math.sin(a)).toFixed(2)},${(H / 2 - STAR_R * Math.cos(a)).toFixed(2)}`;
    })
    .join(" ");

export function IsraelFlag({ className = "" }: { className?: string }) {
  return (
    <WavingFlag id="il-flag" className={className}>
      <rect width={W} height={H} fill="#fbfdff" />
      <rect y="15" width={W} height="25" fill="#0038b8" />
      <rect y="120" width={W} height="25" fill="#0038b8" />
      <g fill="none" stroke="#0038b8" strokeWidth="5.5" strokeLinejoin="miter">
        <polygon points={tri(0)} />
        <polygon points={tri(180)} />
      </g>
    </WavingFlag>
  );
}

/** דגל מכבי תל אביב — צהוב עם פסים כחולים וסמל המועדון במרכז */
export function MaccabiFlag({ className = "" }: { className?: string }) {
  return (
    <WavingFlag id="mta-flag" delay={0.7} className={className}>
      <rect width={W} height={H} fill="#ffd23f" />
      <rect y="15" width={W} height="25" fill="#1d4aa8" />
      <rect y="120" width={W} height="25" fill="#1d4aa8" />
      <circle cx={W / 2} cy={H / 2} r="45" fill="#1d4aa8" />
      <image href="/maccabi-logo.webp" x={W / 2 - 42} y={H / 2 - 42} width="84" height="84" preserveAspectRatio="xMidYMid meet" />
    </WavingFlag>
  );
}
