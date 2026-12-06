"use client";

import { useEffect, useMemo, useState } from "react";
import type { Fund, FundsData } from "@/lib/funds";
import { periodLabel } from "@/lib/format";
import { validateFunds } from "@/lib/funds-validate";

/**
 * חיפוש מסלול חיסכון (חברה → מסלול), סיכום תשואות, ודירוג המסלול מול מסלולים דומים (עד 10 ברשימה).
 * משמש את "קרנות ותשואות" (קרנות השתלמות) ואת "פנסיה" (קרנות פנסיה וביטוח מנהלים).
 * הבחירה נשמרת בכתובת (?fund=) כדי שאפשר יהיה לחזור אליה או לשתף.
 */

/** כיתובים לפי המוצר */
export type Labels = { search: string; placeholder: string; noun: string; idLabel: string; segmentsLabel?: string };
const GEMEL_LABELS: Labels = { search: "חיפוש קרן השתלמות", placeholder: "חברה, מסלול או מס׳ קופה — למשל: מגדל מניות", noun: "מסלולי קרנות השתלמות", idLabel: "מס׳ קופה" };

type Metric = "ytd" | "y1" | "y3" | "y5";
const METRICS: { key: Metric; label: string; long: string }[] = [
  { key: "ytd", label: "מתחילת השנה", long: "מתחילת השנה" },
  { key: "y1", label: "12 חודשים", long: "ב-12 החודשים האחרונים" },
  { key: "y3", label: "3 שנים", long: "מצטברת ב-3 שנים" },
  { key: "y5", label: "5 שנים", long: "מצטברת ב-5 שנים" },
];

const SHORT_MONTHS = ["ינו׳", "פבר׳", "מרץ", "אפר׳", "מאי", "יוני", "יולי", "אוג׳", "ספט׳", "אוק׳", "נוב׳", "דצמ׳"];

const sign = (v: number) => (v > 0 ? "+" : v < 0 ? "−" : "");
const fmtPct = (v: number | null | undefined, d = 2) => (v == null ? "—" : `${sign(v)}${Math.abs(v).toFixed(d)}%`);
const tone = (v: number | null | undefined) => (v == null ? "text-muted" : v > 0 ? "text-up" : v < 0 ? "text-down" : "text-ink");
const fmtAssets = (m: number) => (m >= 1000 ? `${(m / 1000).toLocaleString("he-IL", { maximumFractionDigits: 1 })} מיליארד ₪` : `${Math.round(m).toLocaleString("he-IL")} מיליון ₪`);

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`rounded-[var(--radius-card)] border border-royal/10 bg-white shadow-[0_14px_40px_-24px_rgba(19,48,110,.45)] ${className}`}>{children}</section>;
}
function Title({ children, sub }: { children: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <h2 className="mb-2 mt-6 flex flex-wrap items-baseline gap-x-2 text-[19px] font-extrabold text-navy">
      {children}
      {sub && <span className="text-[12.5px] font-semibold text-muted">{sub}</span>}
    </h2>
  );
}

/* ---------------- בחירה: חיפוש, חברה, מסלול ---------------- */

/** מספר הקופה — מוצג תמיד ליד כל מסלול */
function IdTag({ id, label, light = false }: { id: number; label: string; light?: boolean }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-px text-[11px] font-bold ${light ? "bg-white/15 text-white/90" : "bg-royal/[0.07] text-royal"}`}>
      {label} <span dir="ltr" className="tabular">{id}</span>
    </span>
  );
}

function TrackRow({ f, onPick, active, idLabel }: { f: Fund; onPick: (f: Fund) => void; active: boolean; idLabel: string }) {
  return (
    <li>
      <button
        type="button"
        onClick={() => onPick(f)}
        aria-pressed={active}
        className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-right transition-colors ${active ? "bg-gold/40" : "hover:bg-royal/[0.05]"}`}
      >
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-1.5"><span className="truncate text-[15px] font-bold text-ink">{f.company} · {f.track}</span><IdTag id={f.id} label={idLabel} /></span>
          <span className="block truncate text-[12px] text-muted">{f.segment ? `${f.segment} · ` : ""}{f.group}{f.open ? "" : ` · ${f.population}`} · {fmtAssets(f.assets)}</span>
        </span>
        <span className="shrink-0 text-left">
          <span dir="ltr" className={`tabular block text-[15px] font-extrabold ${tone(f.ytd)}`}>{fmtPct(f.ytd)}</span>
          <span className="block text-[11px] text-muted">מתחילת השנה</span>
        </span>
      </button>
    </li>
  );
}

function Picker({ funds, leading, sel, onPick, labels }: { funds: Fund[]; leading: string[]; sel: Fund | null; onPick: (f: Fund) => void; labels: Labels }) {
  const [q, setQ] = useState("");
  const [company, setCompany] = useState<string | null>(sel?.company ?? null);
  // סוגי מוצר (פנסיה מקיפה/כללית, תקופות פוליסה) — מהנפוץ לנדיר
  const segments = useMemo(() => {
    const c = new Map<string, number>();
    for (const f of funds) if (f.segment) c.set(f.segment, (c.get(f.segment) ?? 0) + 1);
    return [...c].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  }, [funds]);
  const [segment, setSegment] = useState<string>(sel?.segment || segments[0] || "");
  useEffect(() => { if (sel) { setCompany(sel.company); if (sel.segment) setSegment(sel.segment); } }, [sel]);

  const term = q.trim();
  const results = useMemo(() => {
    if (term.length < 2) return [];
    const words = term.split(/\s+/);
    // חיפוש גם לפי מספר הקופה
    return funds.filter((f) => words.every((w) => `${f.name} ${f.company} ${f.group} ${f.id}`.includes(w))).slice(0, 12);
  }, [funds, term]);
  const tracks = useMemo(() => (company ? funds.filter((f) => f.company === company && (!segment || f.segment === segment)) : []), [funds, company, segment]);
  const list = term.length >= 2 ? results : tracks;

  return (
    <Card className="p-3">
      {segments.length > 1 && (
        <div className="mb-3">
          <p className="mb-1.5 text-[12px] font-semibold text-muted">{labels.segmentsLabel ?? "סוג"}</p>
          <div role="tablist" className="flex gap-1 overflow-x-auto rounded-xl bg-royal/[0.06] p-1">
            {segments.map((sg) => (
              <button key={sg} role="tab" type="button" aria-selected={segment === sg} onClick={() => setSegment(sg)} className={`flex-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[13px] font-bold transition-colors ${segment === sg ? "bg-white text-navy shadow-sm" : "text-royal"}`}>
                {sg}
              </button>
            ))}
          </div>
        </div>
      )}
      <label htmlFor="fund-q" className="mb-1.5 block text-[13px] font-bold text-navy">{labels.search}</label>
      <div className="relative">
        <svg viewBox="0 0 24 24" className="pointer-events-none absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2 text-royal/60" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <input
          id="fund-q"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={labels.placeholder}
          autoComplete="off"
          enterKeyHint="search"
          className="w-full rounded-xl border border-line bg-night/60 py-2.5 pe-3 ps-10 text-[16px] outline-none focus:border-royal focus:bg-white"
        />
      </div>

      <p className="mb-1.5 mt-3 text-[12px] font-semibold text-muted">או בחרו חברה מובילה</p>
      <div className="flex flex-wrap gap-1.5">
        {leading.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => { setQ(""); setCompany((x) => (x === c ? null : c)); }}
            aria-pressed={company === c && term.length < 2}
            className={`rounded-full border px-3 py-1.5 text-[13.5px] font-bold transition-colors ${company === c && term.length < 2 ? "border-navy bg-navy text-white" : "border-royal/15 bg-royal/[0.04] text-royal hover:bg-royal/10"}`}
          >
            {c}
          </button>
        ))}
      </div>

      {(term.length >= 2 || company) && (
        <div className="mt-3 border-t border-line pt-2">
          <p className="px-1 pb-1 text-[12px] font-semibold text-muted">
            {term.length >= 2 ? (results.length ? `${results.length} מסלולים נמצאו` : `לא נמצאו מסלולים עבור „${term}“`) : `המסלולים של ${company}${segment ? ` · ${segment}` : ""} · בחרו מסלול`}
          </p>
          <ul className="max-h-[340px] overflow-y-auto overscroll-contain">
            {list.map((f) => <TrackRow key={f.id} f={f} onPick={(x) => { onPick(x); setQ(""); }} active={sel?.id === f.id} idLabel={labels.idLabel} />)}
          </ul>
        </div>
      )}
    </Card>
  );
}

/* ---------------- סיכום המסלול ---------------- */

function Summary({ f, rank, n, idLabel }: { f: Fund; rank: number; n: number; idLabel: string }) {
  const cells: [string, number | null][] = [["חודש אחרון", f.m1], ["12 חודשים", f.y1], ["3 שנים", f.y3], ["5 שנים", f.y5]];
  return (
    <section className="relative isolate overflow-hidden rounded-[var(--radius-card)] bg-gradient-to-br from-navy via-royal to-royal-2 p-4 text-white shadow-[0_18px_40px_-20px_rgba(19,48,110,0.8)]">
      <div className="maccabi-stripes absolute inset-0 -z-10 opacity-60" />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-white/75">{f.company} · {f.segment ? `${f.segment} · ` : ""}{f.group}</p>
          <h2 className="text-[22px] font-black leading-tight">{f.track}</h2>
          <div className="mt-1"><IdTag id={f.id} label={idLabel} light /></div>
        </div>
        {n > 1 && (
          <div className="shrink-0 rounded-2xl bg-gold px-3 py-1.5 text-center text-navy shadow-[0_6px_16px_-6px_rgba(0,0,0,.4)]">
            <div className="text-[11px] font-bold leading-tight">דירוג בקבוצה</div>
            <div className="text-[20px] font-black leading-tight"><span className="tabular">{rank}</span><span className="text-[13px] font-bold"> / {n}</span></div>
          </div>
        )}
      </div>

      <div className="mt-3 flex items-end justify-between gap-3">
        <div>
          <div className="text-[12px] font-semibold text-white/70">תשואה מתחילת השנה</div>
          <div dir="ltr" className="tabular text-[40px] font-black leading-none tracking-tight">{fmtPct(f.ytd)}</div>
        </div>
        <div className="text-left text-[12px] text-white/75">
          <div>ממוצע שנתי (5 שנים)</div>
          <div dir="ltr" className="tabular text-[17px] font-extrabold text-white">{fmtPct(f.avg5)}</div>
        </div>
      </div>

      <dl className="mt-3 grid grid-cols-4 gap-1.5">
        {cells.map(([k, v]) => (
          <div key={k} className="rounded-xl bg-white/[0.12] px-1 py-2 text-center ring-1 ring-white/10">
            <dt className="text-[11px] text-white/70">{k}</dt>
            <dd dir="ltr" className="tabular text-[15px] font-extrabold">{fmtPct(v, k === "חודש אחרון" ? 2 : 1)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/* ---------------- דירוג בקבוצה ---------------- */

function Ranking({ f, peers, metric, setMetric, onPick, idLabel }: { f: Fund; peers: Fund[]; metric: Metric; setMetric: (m: Metric) => void; onPick: (f: Fund) => void; idLabel: string }) {
  const sorted = peers.filter((p) => p[metric] != null).sort((a, b) => b[metric]! - a[metric]!);
  const rank = sorted.findIndex((p) => p.id === f.id) + 1;
  const top = sorted.slice(0, 10);
  const vals = sorted.map((p) => p[metric]!);
  const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
  const max = Math.max(...vals.map(Math.abs), 0.01);
  const m = METRICS.find((x) => x.key === metric)!;
  // אחוזון: 100% = הכי טוב בקבוצה
  const pctile = sorted.length > 1 && rank ? Math.round((1 - (rank - 1) / (sorted.length - 1)) * 100) : null;

  const row = (p: Fund, i: number) => {
    const v = p[metric]!;
    const me = p.id === f.id;
    return (
      <li key={p.id}>
        <button type="button" onClick={() => onPick(p)} className={`grid w-full grid-cols-[22px_1fr_auto] items-center gap-2 rounded-xl px-2 py-1.5 text-right ${me ? "bg-gold/45 ring-1 ring-gold" : "hover:bg-royal/[0.04]"}`}>
          <span className={`tabular text-center text-[13px] font-extrabold ${i < 3 ? "text-navy" : "text-muted"}`}>{i + 1}</span>
          <span className="min-w-0">
            <span className={`block truncate text-[13.5px] ${me ? "font-extrabold text-navy" : "font-semibold text-ink"}`}>{p.company} · {p.track}</span>
            <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-royal/[0.07]">
              <span className={`block h-full rounded-full ${me ? "bg-navy" : v >= 0 ? "bg-royal-2/70" : "bg-down/60"}`} style={{ width: `${Math.max(3, (Math.abs(v) / max) * 100)}%` }} />
            </span>
            <span className="mt-0.5 block text-[11px] text-muted">{idLabel} <span dir="ltr" className="tabular font-semibold text-royal">{p.id}</span> · דמי ניהול {p.fee != null ? `${p.fee.toFixed(2)}%` : "—"} · שארפ {p.sharpe ?? "—"} · {fmtAssets(p.assets)}</span>
          </span>
          <span dir="ltr" className={`tabular text-[15px] font-extrabold ${tone(v)}`}>{fmtPct(v, 2)}</span>
        </button>
      </li>
    );
  };

  return (
    <Card className="p-3">
      {/* בחירת תקופה */}
      <div role="tablist" aria-label="תקופת הדירוג" className="grid grid-cols-4 gap-1 rounded-xl bg-royal/[0.06] p-1">
        {METRICS.map((x) => (
          <button key={x.key} role="tab" type="button" aria-selected={metric === x.key} onClick={() => setMetric(x.key)} className={`rounded-lg py-1.5 text-[12.5px] font-bold transition-colors ${metric === x.key ? "bg-white text-navy shadow-sm" : "text-royal"}`}>
            {x.label}
          </button>
        ))}
      </div>

      {rank > 0 ? (
        <div className="mt-3 flex items-center gap-3 rounded-xl bg-night px-3 py-2.5">
          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-bold text-ink">
              מקום <span className="tabular text-[18px] font-black text-navy">{rank}</span> מתוך <span className="tabular">{sorted.length}</span> מסלולי {f.group}{f.segment ? ` · ${f.segment}` : ""}
            </p>
            <p className="text-[12px] text-muted">לפי תשואה {m.long} · ממוצע הקבוצה <span dir="ltr" className="tabular font-bold">{fmtPct(avg)}</span></p>
          </div>
          {pctile != null && (
            <div className="w-[92px] shrink-0">
              <div className="relative h-2 rounded-full bg-gradient-to-l from-up via-gold to-down/70">
                <span className="absolute top-1/2 h-4 w-4 -translate-y-1/2 translate-x-1/2 rounded-full border-2 border-white bg-navy shadow" style={{ right: `${100 - pctile}%` }} />
              </div>
              <p className="mt-1 text-center text-[11px] font-semibold text-muted">טוב מ-{Math.max(0, pctile)}%</p>
            </div>
          )}
        </div>
      ) : (
        <p className="mt-3 rounded-xl bg-night px-3 py-2.5 text-[13px] text-muted">אין למסלול הזה נתון תשואה {m.long}.</p>
      )}

      <ol className="mt-2 flex flex-col gap-0.5">
        {top.map(row)}
        {rank > 10 && (
          <>
            <li aria-hidden className="py-0.5 text-center text-[13px] leading-none text-faint">⋯</li>
            {row(f, rank - 1)}
          </>
        )}
      </ol>
      <p className="mt-2 px-1 text-[11.5px] text-faint">המסלולים הפתוחים לכלל הציבור בקבוצה, מהגבוה לנמוך. לחיצה על מסלול מציגה אותו.</p>
    </Card>
  );
}

/* ---------------- גרף 12 חודשים ---------------- */

function Chart({ f, peers, months }: { f: Fund; peers: Fund[]; months: string[] }) {
  const cum = (s: (number | null)[]) => { let v = 1; return s.map((x) => (v *= 1 + (x ?? 0) / 100) * 100 - 100); };
  const full = peers.filter((p) => p.series.every((x) => x != null));
  if (!f.series.every((x) => x != null) || !full.length) return null;
  const mine = cum(f.series);
  const avgSeries = f.series.map((_, i) => full.reduce((a, p) => a + p.series[i]!, 0) / full.length);
  const group = cum(avgSeries);
  const W = 340, H = 150, P = { l: 6, r: 34, t: 12, b: 22 };
  const all = [0, ...mine, ...group];
  const lo = Math.min(...all), hi = Math.max(...all);
  const x = (i: number) => P.l + (i / (mine.length - 1)) * (W - P.l - P.r);
  const y = (v: number) => P.t + (1 - (v - lo) / (hi - lo || 1)) * (H - P.t - P.b);
  const path = (s: number[]) => s.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const ticks = [lo, (lo + hi) / 2, hi];
  const lastMine = mine[mine.length - 1], lastGroup = group[group.length - 1];

  return (
    <Card className="p-3">
      <div className="mb-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] font-semibold">
        <span className="inline-flex items-center gap-1.5 text-navy"><span className="h-[3px] w-5 rounded-full bg-navy" />{f.track} <b dir="ltr" className={`tabular ${tone(lastMine)}`}>{fmtPct(lastMine, 1)}</b></span>
        <span className="inline-flex items-center gap-1.5 text-muted"><span className="h-0 w-5 border-t-2 border-dashed border-faint" />ממוצע הקבוצה <b dir="ltr" className="tabular">{fmtPct(lastGroup, 1)}</b></span>
      </div>
      {/* הגרף משמאל לימין כמו ציר זמן רגיל: החודש האחרון בצד ימין */}
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`תשואה מצטברת ב-12 חודשים: ${fmtPct(lastMine, 1)}, ממוצע הקבוצה ${fmtPct(lastGroup, 1)}`} style={{ direction: "ltr" }}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke="rgb(29 74 168 / 0.08)" />
            <text x={W - P.r + 4} y={y(t) + 3.5} fontSize="10" fill="#8490a8">{t.toFixed(0)}%</text>
          </g>
        ))}
        {lo < 0 && hi > 0 && <line x1={P.l} x2={W - P.r} y1={y(0)} y2={y(0)} stroke="rgb(29 74 168 / 0.25)" />}
        <path d={`${path(mine)}L${x(mine.length - 1)},${y(lo)}L${x(0)},${y(lo)}Z`} fill="url(#fundfill)" opacity="0.5" />
        <defs><linearGradient id="fundfill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#4f7fd6" stopOpacity="0.45" /><stop offset="1" stopColor="#4f7fd6" stopOpacity="0" /></linearGradient></defs>
        <path d={path(group)} fill="none" stroke="#8490a8" strokeWidth="1.8" strokeDasharray="4 3" />
        <path d={path(mine)} fill="none" stroke="#13306e" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={x(mine.length - 1)} cy={y(lastMine)} r="4" fill="#ffd23f" stroke="#13306e" strokeWidth="2" />
        {months.map((p, i) => (i % 2 === 1 || i === months.length - 1) && (
          <text key={p} x={x(i)} y={H - 6} fontSize="10" fill="#8490a8" textAnchor="middle">{SHORT_MONTHS[Number(p.slice(4, 6)) - 1]}</text>
        ))}
      </svg>
    </Card>
  );
}

/* ---------------- פרטי הקופה ---------------- */

function Details({ f, idLabel }: { f: Fund; idLabel: string }) {
  const bars: [string, number | null][] = [["חשיפה למניות", f.stocks], ["חשיפה לחו״ל", f.foreign], ["חשיפה למט״ח", f.fx], ["נכסים סחירים ונזילים", f.liquid]];
  const facts: [string, string][] = [
    [idLabel.replace("מס׳", "מספר"), String(f.id)],
    ["דמי ניהול מצבירה", f.fee != null ? `${f.fee.toFixed(2)}%` : "—"],
    ...(f.depositFee != null ? [["דמי ניהול מהפקדה", `${f.depositFee.toFixed(2)}%`] as [string, string]] : []),
    ["היקף נכסים", fmtAssets(f.assets)],
    ["שארפ", f.sharpe != null ? String(f.sharpe) : "—"],
    ["סטיית תקן", f.sd != null ? `${f.sd}%` : "—"],
    ["ממוצע שנתי (3 שנים)", fmtPct(f.avg3)],
    ["ותק המסלול", f.inception ? `מאז ${f.inception.slice(0, 4)}` : "—"],
  ];
  return (
    <Card className="p-3">
      <dl className="grid grid-cols-2 gap-1.5">
        {facts.map(([k, v]) => (
          <div key={k} className="rounded-xl bg-night px-3 py-2">
            <dt className="text-[11.5px] text-muted">{k}</dt>
            <dd className="tabular text-[15px] font-extrabold text-ink" dir={/[%₪]|\d/.test(v) && !/[א-ת]/.test(v) ? "ltr" : undefined}>{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-3 flex flex-col gap-2.5 px-1">
        {bars.map(([k, v]) => (
          <div key={k}>
            <div className="mb-1 flex justify-between text-[12.5px]"><span className="font-semibold text-ink">{k}</span><span dir="ltr" className="tabular font-bold text-navy">{v != null ? `${v.toFixed(1)}%` : "—"}</span></div>
            <div className="h-2 overflow-hidden rounded-full bg-royal/[0.07]"><div className="h-full rounded-full bg-gradient-to-l from-royal to-royal-2" style={{ width: `${Math.min(100, Math.max(0, v ?? 0))}%` }} /></div>
          </div>
        ))}
      </div>
      <p className="mt-3 px-1 text-[11.5px] text-faint">{f.name} · {idLabel} {f.id}</p>
    </Card>
  );
}

/* ---------------- הדף ---------------- */

export function FundsExplorer({ data: raw, leading, labels = GEMEL_LABELS, query = "" }: { data: FundsData; leading?: string[]; labels?: Labels; query?: string }) {
  // אימות שני — בדפדפן, לפני ההצגה
  const data = useMemo<FundsData>(() => validateFunds(raw).data ?? { ...raw, funds: [], ok: false }, [raw]);
  const [selId, setSelId] = useState<number | null>(null);
  const [metric, setMetric] = useState<Metric>("y3");

  // בחירה מהכתובת (?fund=) — לחזרה ולשיתוף
  useEffect(() => {
    const id = Number(new URLSearchParams(location.search).get("fund"));
    if (id && data.funds.some((f) => f.id === id)) setSelId(id);
  }, [data.funds]);

  const sel = data.funds.find((f) => f.id === selId) ?? null;
  const pick = (f: Fund) => {
    setSelId(f.id);
    try { history.replaceState(null, "", `?${query ? `${query}&` : ""}fund=${f.id}`); } catch { /* ignore */ }
    requestAnimationFrame(() => document.getElementById("fund-summary")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  // מסלולים דומים: אותה קבוצה ואותו סוג מוצר, פתוחים לציבור (והמסלול שנבחר עצמו)
  const peers = useMemo(() => (sel ? data.funds.filter((p) => p.group === sel.group && p.segment === sel.segment && (p.open || p.id === sel.id)) : []), [data.funds, sel]);
  const rankOf = (m: Metric) => {
    const s = peers.filter((p) => p[m] != null).sort((a, b) => b[m]! - a[m]!);
    return { rank: s.findIndex((p) => p.id === sel?.id) + 1, n: s.length };
  };
  const r = rankOf(metric);

  if (!data.ok) return <Card className="p-5 text-center text-[14px] text-muted">הנתונים אינם זמינים כרגע. נסו שוב מאוחר יותר.</Card>;

  return (
    <div>
      <Picker funds={data.funds} leading={data.leading ?? leading ?? []} sel={sel} onPick={pick} labels={labels} />

      {sel ? (
        <div id="fund-summary" className="scroll-mt-4">
          <Title sub={`נכון ל${periodLabel(data.period)}`}>סיכום תשואות</Title>
          <Summary f={sel} rank={r.rank} n={r.n} idLabel={labels.idLabel} />

          <Title sub={`${r.n} מסלולי ${sel.group}${sel.segment ? ` · ${sel.segment}` : ""} · עד 10 המובילים`}>דירוג מול מסלולים דומים</Title>
          <Ranking f={sel} peers={peers} metric={metric} setMetric={setMetric} onPick={pick} idLabel={labels.idLabel} />

          <Title sub="תשואה מצטברת מול ממוצע הקבוצה">12 החודשים האחרונים</Title>
          <Chart f={sel} peers={peers} months={data.months} />

          <Title>פרטי המסלול</Title>
          <Details f={sel} idLabel={labels.idLabel} />
        </div>
      ) : (
        <Card className="mt-4 p-5 text-center">
          <p className="text-[15px] font-bold text-navy">בחרו חברה ומסלול כדי לראות את התשואות והדירוג</p>
          <p className="mt-1 text-[13px] text-muted">{data.funds.filter((f) => f.open).length} {labels.noun} פתוחים לציבור · נכון ל{periodLabel(data.period)}</p>
        </Card>
      )}

      <p className="mb-6 mt-5 text-[11.5px] leading-relaxed text-muted">
        מקור: {data.source ?? "גמל-נט"}, משרד האוצר – רשות שוק ההון (data.gov.il), נכון ל{periodLabel(data.period)}
        {data.checkedAt && <> · נבדק <span className="tabular">{new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(data.checkedAt))}</span></>}.
        {" "}תשואות נומינליות ברוטו (לפני דמי ניהול), כפי שהגופים המנהלים מדווחים למשרד האוצר. תשואת 12 חודשים מחושבת משרשור התשואות החודשיות, ומוצגת רק במסלולים שבהם שרשור החודשים מתחילת השנה תואם את התשואה הרשמית. תשואת עבר אינה מבטיחה תשואה בעתיד ואין במידע המלצה.
      </p>
    </div>
  );
}
