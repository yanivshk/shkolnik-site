"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { DEFAULT_RAIN_PLACE, RAIN_PLACES, type RainPlace } from "@/lib/rain-places";
import { Card, PlacePicker, Segmented, Title } from "./ui";

/**
 * תחזית משקעים לפי יישוב — חמישה מודלים (Open-Meteo): ECMWF, GFS, ICON, GEM, ARPEGE.
 * הבקשה נשלחת ישירות מהדפדפן (מכסת הבקשות של כל משתמש בנפרד — לא נחסמים על מכסה משותפת של שרת).
 * ECMWF מתפרסם כל 3 שעות — מחולק שווה לשעות (סכום התחזית נשמר).
 * ברירת המחדל: ICON — מעל ישראל ברזולוציה של כ-7 ק״מ (ICON-EU), כך שערים סמוכות מקבלות ערכים משלהן;
 * ECMWF כאן ברזולוציה של כ-25 ק״מ, ולכן ערים קרובות חולקות לעיתים אותה נקודת רשת ואותם ערכים.
 */

const MODELS = [
  { key: "ecmwf_ifs025", label: "ECMWF", color: "#06b6d4" },
  { key: "gfs_seamless", label: "GFS", color: "#8b5cf6" },
  { key: "icon_seamless", label: "ICON", color: "#f59e0b" },
  { key: "gem_seamless", label: "GEM", color: "#10b981" },
  { key: "meteofrance_seamless", label: "ARPEGE", color: "#f43f5e" },
] as const;
type ModelKey = (typeof MODELS)[number]["key"];
type Agg = 1 | 6 | 24;
type Range = 1 | 3 | 5 | 7 | 10;

type Series = { time: string[]; byModel: Record<ModelKey, (number | null)[]> };
type Bucket = { start: string; values: (number | null)[] }; // ערך לכל עיר/מודל

const API = "https://api.open-meteo.com/v1/forecast";

/** ECMWF (ועוד מודלים עם רזולוציה של כמה שעות): ערך אחרי שעות ריקות = סכום התקופה — מחלקים שווה */
export function spreadGaps(xs: (number | null)[]): (number | null)[] {
  const out = [...xs];
  for (let i = 0; i < xs.length; i++) {
    const v = xs[i];
    if (v == null) continue;
    let k = 0;
    while (k < 2 && i - k - 1 >= 0 && xs[i - k - 1] == null) k++;
    if (!k) continue;
    // רק אם לפני החור יש ערך (כלומר זה באמת חור של רזולוציה, ולא תחילת הנתונים או סוף טווח המודל)
    if (i - k - 1 < 0) continue;
    for (let j = i - k; j <= i; j++) out[j] = v / (k + 1);
  }
  return out;
}

async function fetchSeries(places: RainPlace[]): Promise<Series[]> {
  const p = new URLSearchParams({
    latitude: places.map((x) => x.lat).join(","),
    longitude: places.map((x) => x.lon).join(","),
    hourly: "precipitation",
    models: MODELS.map((m) => m.key).join(","),
    forecast_days: "11",
    timezone: "Asia/Jerusalem",
  });
  const r = await fetch(`${API}?${p}`);
  if (!r.ok) throw new Error(r.status === 429 ? "busy" : "error");
  const d = await r.json();
  const list = (Array.isArray(d) ? d : [d]) as { hourly: Record<string, (number | null)[] | string[]> }[];
  return list.map((loc) => {
    const time = loc.hourly.time as string[];
    const byModel = {} as Series["byModel"];
    for (const m of MODELS) {
      const raw = ((loc.hourly[`precipitation_${m.key}`] as (number | null)[]) ?? []).map((v) => (typeof v === "number" && v >= 0 && v < 300 ? v : null));
      byModel[m.key] = spreadGaps(raw);
    }
    return { time, byModel };
  });
}

/** תחילות הבלוקים בחלוקת "6 שעות": 00, 06, 12, 18 — ובנוסף 22:00 (ערב/לילה) */
const SLOT_STARTS = [0, 6, 12, 18, 22];
const isSlotStart = (h: number) => SLOT_STARTS.includes(h);

/** חלוקה לבלוקים של שעה / 6 שעות / יממה מהשעה הנוכחית, לטווח הימים שנבחר */
function buckets(s: Series, model: ModelKey, agg: Agg, range: Range, fromIso: string): { start: string; v: number | null }[] {
  const start = s.time.findIndex((t) => t >= fromIso);
  if (start < 0) return [];
  const xs = s.byModel[model];
  const end = Math.min(s.time.length, start + range * 24);
  const out: { start: string; v: number | null }[] = [];
  let i = start;
  while (i < end) {
    let j = i + 1;
    if (agg === 24) { const d = s.time[i].slice(0, 10); while (j < end && s.time[j].slice(0, 10) === d) j++; }
    else if (agg === 6) { while (j < end && !isSlotStart(Number(s.time[j].slice(11, 13)))) j++; }
    const part = xs.slice(i, j);
    const known = part.filter((x): x is number => x != null);
    out.push({ start: s.time[i], v: known.length === part.length ? Math.round(known.reduce((a, b) => a + b, 0) * 10) / 10 : known.length ? Math.round(known.reduce((a, b) => a + b, 0) * 10) / 10 : null });
    i = j;
  }
  return out;
}

/** סולם הצבעים לכמות משקעים בבלוק (מ״מ) — משמש גם למקרא מתחת לטבלה */
const RAIN_SCALE: [number, string, string][] = [
  [0.1, "#bfe3ff", "טפטוף"], [0.5, "#6ec1ff", "קל מאוד"], [1, "#2f8cf6", "קל"], [2, "#1e5bd8", "קל–בינוני"], [5, "#00b02c", "בינוני"],
  [10, "#ffcf00", "חזק"], [20, "#ff7d01", "חזק מאוד"], [40, "#e10a12", "סוער"], [80, "#d00078", "קיצוני"],
];
/** צבע לכמות משקעים בבלוק (מ״מ) */
function amountColor(mm: number | null): string {
  if (mm == null) return "transparent";
  const s: [number, string][] = RAIN_SCALE.map(([t, c]) => [t, c]);
  let c = "transparent";
  for (const [t, col] of s) if (mm >= t) c = col;
  return c;
}
const darkText = (mm: number | null) => mm != null && mm >= 1 && !(mm >= 5 && mm < 20);

const DAYS = ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "ש׳"];
function label(iso: string, agg: Agg) {
  const d = new Date(`${iso}:00`);
  const day = `${DAYS[d.getDay()]} ${d.getDate()}.${d.getMonth() + 1}`;
  return agg === 24 ? day : `${iso.slice(11, 13)}:00`;
}
function dayOf(iso: string) { const d = new Date(`${iso}:00`); return `${DAYS[d.getDay()]} ${d.getDate()}.${d.getMonth() + 1}`; }

export function ForecastTab() {
  const [data, setData] = useState<{ places: RainPlace[]; series: Series[] } | null>(null);
  const [custom, setCustom] = useState<{ place: RainPlace; series: Series } | null>(null);
  const [status, setStatus] = useState<"loading" | "ok" | "busy" | "error">("loading");
  const [place, setPlace] = useState<RainPlace>(DEFAULT_RAIN_PLACE);
  const [model, setModel] = useState<ModelKey>("icon_seamless");
  const [agg, setAgg] = useState<Agg>(6);
  const [range, setRange] = useState<Range>(3);
  const [compare, setCompare] = useState(false);

  const load = useCallback(async () => {
    setStatus("loading");
    try { setData({ places: RAIN_PLACES, series: await fetchSeries(RAIN_PLACES) }); setStatus("ok"); }
    catch (e) { setStatus((e as Error).message === "busy" ? "busy" : "error"); }
  }, []);
  useEffect(() => { load(); }, [load]);

  // יישוב מחוץ לרשימה — בקשה נפרדת
  useEffect(() => {
    if (RAIN_PLACES.some((p) => p.name === place.name) || custom?.place.name === place.name) return;
    let live = true;
    fetchSeries([place]).then(([s]) => live && setCustom({ place, series: s })).catch(() => live && setCustom(null));
    return () => { live = false; };
  }, [place, custom]);

  const fromIso = useMemo(() => {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
    return `${p.year}-${p.month}-${p.day}T${p.hour}:00`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const seriesOf = (p: RainPlace) => {
    const i = data?.places.findIndex((x) => x.name === p.name) ?? -1;
    if (i >= 0) return data!.series[i];
    return custom?.place.name === p.name ? custom.series : null;
  };
  const sel = seriesOf(place);
  const m = MODELS.find((x) => x.key === model)!;

  return (
    <div>
      <Card className="p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-[13px] font-bold text-navy">תחזית משקעים לפי יישוב</span>
          <PlacePicker value={place} onChange={setPlace} />
        </div>
        <div className="flex flex-col gap-2">
          <Segmented<ModelKey | "cmp">
            label="מודל"
            cols={3}
            value={compare ? "cmp" : model}
            onChange={(v) => { if (v === "cmp") setCompare(true); else { setCompare(false); setModel(v); } }}
            options={[...MODELS.map((x) => ({ v: x.key as ModelKey | "cmp", label: <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: x.color }} />{x.label}</span> })), { v: "cmp", label: "השוואה" }]}
          />
          <div className="grid grid-cols-[auto_1fr] gap-2">
            <Segmented<string> label="חלוקה" value={String(agg)} onChange={(v) => setAgg(Number(v) as Agg)} options={[{ v: "1", label: "שעתי" }, { v: "6", label: "6 שעות" }, { v: "24", label: "יממה" }]} />
            <Segmented<string> label="טווח" value={String(range)} onChange={(v) => setRange(Number(v) as Range)} options={[1, 3, 5, 7, 10].map((d) => ({ v: String(d), label: d === 1 ? "יממה" : `${d} ימים` }))} />
          </div>
        </div>
      </Card>

      {status !== "ok" ? (
        <Card className="mt-3 p-5 text-center">
          <p className="text-[14px] font-semibold text-muted">{status === "loading" ? "טוען תחזית מחמשת המודלים…" : status === "busy" ? "שירות התחזית עמוס כרגע. נסו שוב בעוד רגע." : "לא הצלחנו לטעון את התחזית."}</p>
          {status !== "loading" && <button type="button" onClick={load} className="mt-3 rounded-full bg-navy px-4 py-1.5 text-[13.5px] font-bold text-white">נסו שוב</button>}
        </Card>
      ) : !sel ? (
        <Card className="mt-3 p-5 text-center text-[14px] text-muted">טוען תחזית ל{place.name}…</Card>
      ) : compare ? (
        <Compare series={sel} place={place} agg={agg} range={range} fromIso={fromIso} />
      ) : (
        <>
          <Single series={sel} place={place} model={model} color={m.color} label={m.label} agg={agg} range={range} fromIso={fromIso} />
          <Title sub={`${m.label} · ${agg === 1 ? "שעתי" : agg === 6 ? "כל 6 שעות" : "יומי"} · מ״מ`}>מפת גשם לפי ערים</Title>
          <Heat data={data!} model={model} agg={agg} range={range} fromIso={fromIso} active={place.name} onPick={setPlace} />
        </>
      )}

      <p className="mb-2 mt-4 text-[11.5px] leading-relaxed text-muted">
        מקור: Open-Meteo, חמישה מודלים: ECMWF (המרכז האירופי), GFS (ארה״ב), ICON (גרמניה), GEM (קנדה) ו-ARPEGE (צרפת). ברירת המחדל היא ICON, שמעל ישראל מחושב ברזולוציה של כ-7 ק״מ, ולכן לכל עיר ערכים משלה; ב-ECMWF (כ-25 ק״מ) ערים סמוכות חולקות לעיתים אותם ערכים. ECMWF מתפרסם ברזולוציה של 3 שעות ומחולק כאן לשעות. טווחי המודלים שונים (ARPEGE עד כ-4 ימים, ICON עד כ-7.5), ומעבר להם מוצג ריק. התחזית להמחשה בלבד.
      </p>
    </div>
  );
}

function Single({ series, place, model, color, label: name, agg, range, fromIso }: { series: Series; place: RainPlace; model: ModelKey; color: string; label: string; agg: Agg; range: Range; fromIso: string }) {
  const b = buckets(series, model, agg, range, fromIso);
  const total = Math.round(b.reduce((a, x) => a + (x.v ?? 0), 0) * 10) / 10;
  const wet = b.filter((x) => (x.v ?? 0) >= 0.5);
  const max = Math.max(1, ...b.map((x) => x.v ?? 0));
  const first = wet[0];
  const W = Math.max(320, b.length * (agg === 1 ? 14 : 30));
  const H = 150;

  return (
    <>
      <Title sub={`${name} · ${range === 1 ? "יממה" : `${range} ימים`}`}>{place.name}</Title>
      <Card className="p-3">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-[12px] font-semibold text-muted">סה״כ משקעים צפויים</p>
            <p className="tabular text-[34px] font-black leading-none text-navy">{total}<span className="text-[15px] font-bold text-muted"> מ״מ</span></p>
          </div>
          <p className="max-w-[55%] text-left text-[12.5px] font-semibold text-ink">{first ? `גשם משמעותי צפוי מ${dayOf(first.start)}${agg !== 24 ? ` בשעה ${first.start.slice(11, 13)}:00` : ""}` : total > 0 ? "טפטוף קל בלבד" : "לא צפוי גשם בטווח הזה"}</p>
        </div>
        <div className="mt-3 overflow-x-auto overscroll-x-contain" dir="ltr">
          <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={`תחזית משקעים ב${place.name}: ${total} מ״מ`}>
            {[0.5, 1].map((f) => <line key={f} x1="0" x2={W} y1={H - 24 - f * (H - 44)} y2={H - 24 - f * (H - 44)} stroke="rgb(29 74 168 / .08)" />)}
            {b.map((x, i) => {
              const bw = W / b.length;
              const h = x.v ? Math.max(2, (x.v / max) * (H - 44)) : 0;
              const showLbl = agg === 24 || (agg === 6 ? x.start.slice(11, 13) === "00" || i === 0 : x.start.slice(11, 13) === "00" || i === 0);
              return (
                <g key={x.start}>
                  {x.v == null ? <rect x={i * bw + 2} y={H - 30} width={bw - 4} height="6" fill="rgb(29 74 168 / .1)" rx="2" /> : <rect x={i * bw + 2} y={H - 24 - h} width={Math.max(2, bw - 4)} height={h} rx="3" fill={color} opacity={0.9} />}
                  {x.v != null && x.v >= 0.5 && bw >= 22 && <text x={i * bw + bw / 2} y={H - 28 - h} textAnchor="middle" fontSize="10" fontWeight="700" fill="#13306e">{x.v}</text>}
                  {showLbl && <text x={i * bw + bw / 2} y={H - 8} textAnchor="middle" fontSize="10" fill="#55637f">{agg === 24 ? label(x.start, 24) : agg === 6 && i % (range > 3 ? 4 : 1) === 0 ? (x.start.slice(11, 13) === "00" ? dayOf(x.start) : `${x.start.slice(11, 13)}:00`) : x.start.slice(11, 13) === "00" ? dayOf(x.start) : ""}</text>}
                </g>
              );
            })}
          </svg>
        </div>
      </Card>
    </>
  );
}

function Heat({ data, model, agg, range, fromIso, active, onPick }: { data: { places: RainPlace[]; series: Series[] }; model: ModelKey; agg: Agg; range: Range; fromIso: string; active: string; onPick: (p: RainPlace) => void }) {
  // לא יותר מ-60 עמודות — בטווח ארוך החלוקה בטבלה גסה יותר
  const a: Agg = agg === 1 && range > 2 ? 6 : agg === 6 && range > 7 ? 24 : agg;
  const rows = data.places.map((p, i) => ({ p, b: buckets(data.series[i], model, a, range, fromIso) }));
  const cols = rows[0]?.b ?? [];
  return (
    <Card className="overflow-hidden">
      {a !== agg && <p className="px-3 pt-2 text-[11.5px] text-muted">בטווח הזה הטבלה מחולקת ל{a === 6 ? "6 שעות" : "ימים"}.</p>}
      <div className="overflow-x-auto overscroll-x-contain">
        <table className="w-max min-w-full border-separate border-spacing-0 text-[11.5px]">
          <thead>
            <tr>
              <th className="sticky right-0 z-10 bg-white px-2 py-1.5 text-right font-bold text-muted">יישוב</th>
              {cols.map((c) => <th key={c.start} className="px-0.5 py-1.5 text-center font-semibold text-muted">{a === 24 ? label(c.start, 24) : c.start.slice(11, 13) === "00" ? <span className="text-navy">{dayOf(c.start)}</span> : c.start.slice(11, 13)}</th>)}
              <th className="px-2 py-1.5 text-center font-bold text-navy">סה״כ</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ p, b }) => {
              const tot = Math.round(b.reduce((s, x) => s + (x.v ?? 0), 0) * 10) / 10;
              const on = p.name === active;
              return (
                <tr key={p.name} onClick={() => onPick(p)} className="cursor-pointer">
                  <th scope="row" className={`sticky right-0 z-10 whitespace-nowrap border-t border-line px-2 py-1 text-right font-bold ${on ? "bg-gold-soft text-navy" : "bg-white text-ink"}`}>{p.name}</th>
                  {b.map((x) => (
                    <td key={x.start} className="border-t border-line p-[2px]">
                      <span className="tabular grid h-6 min-w-[26px] place-items-center rounded font-bold" style={{ background: amountColor(x.v), color: darkText(x.v) ? "white" : "#13306e" }}>{x.v == null ? "·" : x.v >= 0.1 ? x.v : ""}</span>
                    </td>
                  ))}
                  <td className="tabular border-t border-line px-2 text-center font-extrabold text-navy">{tot}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <RainLegend agg={a} />
    </Card>
  );
}

/** מקרא: מה אומר כל צבע, ומה המספר בקובייה */
function RainLegend({ agg }: { agg: Agg }) {
  const period = agg === 1 ? "בשעה שבראש העמודה" : agg === 24 ? "באותה יממה" : "מהשעה שבראש העמודה ועד העמודה הבאה";
  return (
    <div className="border-t border-line px-3 pb-3 pt-2.5">
      <p className="mb-2 text-[12px] font-bold text-navy">מקרא · כמות גשם (מ״מ)</p>
      <div className="grid grid-cols-3 gap-x-2 gap-y-1.5 sm:grid-cols-5">
        {RAIN_SCALE.map(([t, c, name], i) => {
          const next = RAIN_SCALE[i + 1]?.[0];
          return (
            <div key={t} className="flex items-center gap-1.5">
              <span className="h-4 w-6 shrink-0 rounded" style={{ background: c }} />
              <span className="min-w-0 leading-tight">
                <span className="block text-[11.5px] font-bold text-ink">{name}</span>
                <span dir="ltr" className="tabular block text-right text-[10.5px] text-muted">{next ? `${t}–${next}` : `מעל ${t}`}</span>
              </span>
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-muted">
        המספר בקובייה הוא כמות הגשם הצפויה במ״מ {period}{agg === 6 ? " (העמודות: 00, 06, 12, 18 ו-22)" : ""}. קובייה ריקה: פחות מ-0.1 מ״מ. נקודה: אין נתון מהמודל לטווח הזה.
      </p>
    </div>
  );
}

function Compare({ series, place, agg, range, fromIso }: { series: Series; place: RainPlace; agg: Agg; range: Range; fromIso: string }) {
  const per = MODELS.map((m) => ({ m, b: buckets(series, m.key, agg, range, fromIso) }));
  const totals = per.map(({ m, b }) => ({ m, tot: Math.round(b.reduce((s, x) => s + (x.v ?? 0), 0) * 10) / 10, partial: b.some((x) => x.v == null) }));
  const vals = totals.filter((t) => !t.partial).map((t) => t.tot).sort((a, b) => a - b);
  const median = vals.length ? vals[Math.floor(vals.length / 2)] : null;
  const spread = vals.length ? vals[vals.length - 1] - vals[0] : 0;
  const agree = median == null ? null : spread <= Math.max(2, median * 0.35) ? "גבוהה" : spread <= Math.max(5, median * 0.8) ? "בינונית" : "נמוכה";
  // גרף מצטבר
  const cum = per.map(({ m, b }) => { let s = 0; return { m, pts: b.map((x) => (x.v == null ? null : (s += x.v))) }; });
  const n = per[0]?.b.length ?? 0;
  const max = Math.max(1, ...cum.flatMap((c) => c.pts.map((v) => v ?? 0)));
  const W = 340, H = 170, P = { l: 6, r: 30, t: 10, b: 22 };
  const x = (i: number) => P.l + (n > 1 ? (i / (n - 1)) * (W - P.l - P.r) : 0);
  const y = (v: number) => P.t + (1 - v / max) * (H - P.t - P.b);

  return (
    <>
      <Title sub={`חמישה מודלים · ${range === 1 ? "יממה" : `${range} ימים`}`}>השוואת מודלים · {place.name}</Title>
      <Card className="p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-night px-3 py-2">
          <p className="text-[13.5px] font-bold text-ink">חציון: <span className="tabular text-[17px] font-black text-navy">{median ?? "—"}</span> מ״מ</p>
          {agree && <p className="text-[12.5px] font-semibold text-muted">הסכמה בין המודלים: <b className={agree === "גבוהה" ? "text-up" : agree === "נמוכה" ? "text-down" : "text-navy"}>{agree}</b></p>}
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ direction: "ltr" }} role="img" aria-label="משקעים מצטברים לפי מודל">
          {[0.5, 1].map((f) => (
            <g key={f}><line x1={P.l} x2={W - P.r} y1={y(max * f)} y2={y(max * f)} stroke="rgb(29 74 168 / .08)" /><text x={W - P.r + 3} y={y(max * f) + 3.5} fontSize="10" fill="#8490a8">{Math.round(max * f)}</text></g>
          ))}
          {cum.map(({ m, pts }) => {
            const d = pts.map((v, i) => (v == null ? null : `${x(i).toFixed(1)},${y(v).toFixed(1)}`)).filter(Boolean).map((p, i) => `${i ? "L" : "M"}${p}`).join("");
            return <path key={m.key} d={d} fill="none" stroke={m.color} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />;
          })}
          {per[0]?.b.map((c, i) => (c.start.slice(11, 13) === "00" || (agg === 24)) && i % Math.max(1, Math.ceil(n / 7)) === 0 ? <text key={c.start} x={x(i)} y={H - 6} fontSize="10" fill="#8490a8" textAnchor="middle">{dayOf(c.start)}</text> : null)}
        </svg>
        <ul className="mt-2 grid grid-cols-1 gap-1">
          {totals.sort((a, b) => b.tot - a.tot).map(({ m, tot, partial }) => (
            <li key={m.key} className="flex items-center gap-2 rounded-lg px-2 py-1.5">
              <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: m.color }} />
              <span className="w-[64px] text-[13.5px] font-bold text-ink">{m.label}</span>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-royal/[0.07]"><span className="block h-full rounded-full" style={{ width: `${(tot / Math.max(1, ...totals.map((t) => t.tot))) * 100}%`, background: m.color }} /></span>
              <span className="tabular w-[64px] text-left text-[14px] font-extrabold text-navy">{tot} מ״מ</span>
              {partial && <span className="text-[10.5px] text-faint" title="המודל לא מגיע לסוף הטווח">חלקי</span>}
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
