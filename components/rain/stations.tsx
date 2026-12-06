"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import { RAIN_PLACES, km } from "@/lib/rain-places";
import { useLeafletMap } from "./leaflet-map";
import { Card, Segmented, Title, hm } from "./ui";

/**
 * תחנות מדידה — השירות המטאורולוגי החקלאי (משרד החקלאות) ותחנות השירות המטאורולוגי, כל 10 דקות.
 * תחנה משוערת: יישוב בלי תחנה קרובה (6 ק״מ) — ממוצע משוקלל לפי מרחק של 3 התחנות הקרובות, עם לפחות אחת מצפון ואחת מדרום.
 */

type Station = { id: string; name: string; lat: number; lon: number; height: number | null; owner: string; sum: number | null; rain10: number | null; temp: number | null; rh: number | null; wind: number | null; at: string };
type Metric = "sum" | "now" | "temp";
type Point = Station & { virtual?: boolean; sources?: string[] };

const SUM_SCALE: [number, string][] = [[0.1, "#9fd3ff"], [2, "#4aa8ff"], [8, "#1e6ce6"], [16, "#00b02c"], [24, "#9be21b"], [32, "#ffcf00"], [60, "#ff7d01"], [100, "#e10a12"]];
const NOW_SCALE: [number, string][] = [[0.1, "#0165ef"], [1.2, "#008c4d"], [4, "#01d31c"], [9, "#7cff21"], [18, "#ffcf00"], [30, "#ff7d01"], [50, "#e10a12"]];
const TEMP_SCALE: [number, string][] = [[-50, "#5b8def"], [5, "#3fb6e8"], [10, "#3dd1b0"], [15, "#9be21b"], [20, "#ffcf00"], [25, "#ff9a1f"], [30, "#ef4b2e"]];

const valueOf = (s: Station, m: Metric) => (m === "sum" ? s.sum : m === "now" ? (s.rain10 == null ? null : Math.round(s.rain10 * 6 * 10) / 10) : s.temp);
function colorOf(v: number | null, m: Metric) {
  if (v == null) return "#55637f";
  if (m !== "temp" && v < 0.1) return "#3a4766";
  let c = "#3a4766";
  for (const [t, col] of m === "sum" ? SUM_SCALE : m === "now" ? NOW_SCALE : TEMP_SCALE) if (v >= t) c = col;
  return c;
}
/** טקסט ממקור חיצוני שנכנס ל-HTML של החלונית */
const esc = (t: string) => t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const fmt = (v: number | null, m: Metric) => (v == null ? "—" : m === "temp" ? `${Math.round(v)}°` : v >= 10 ? String(Math.round(v)) : String(v));

/** תחנות משוערות ליישובים בלי תחנה קרובה */
function virtuals(st: Station[]): Point[] {
  const out: Point[] = [];
  for (const p of RAIN_PLACES) {
    const near = st.map((s) => ({ s, d: km(p, s) })).sort((a, b) => a.d - b.d);
    if (!near.length || near[0].d < 6) continue;
    const pick = near.slice(0, 3);
    if (!pick.some((x) => x.s.lat > p.lat)) { const n = near.find((x) => x.s.lat > p.lat); if (n) pick[2] = n; }
    if (!pick.some((x) => x.s.lat <= p.lat)) { const n = near.find((x) => x.s.lat <= p.lat); if (n) pick[2] = n; }
    const avg = (f: (s: Station) => number | null) => {
      const xs = pick.map((x) => ({ v: f(x.s), w: 1 / Math.max(1, x.d) ** 2 })).filter((x) => x.v != null);
      return xs.length ? Math.round((xs.reduce((a, x) => a + x.v! * x.w, 0) / xs.reduce((a, x) => a + x.w, 0)) * 10) / 10 : null;
    };
    out.push({ id: `v-${p.name}`, name: p.name, lat: p.lat, lon: p.lon, height: null, owner: "", sum: avg((s) => s.sum), rain10: avg((s) => s.rain10), temp: avg((s) => s.temp), rh: avg((s) => s.rh), wind: avg((s) => s.wind), at: pick[0].s.at, virtual: true, sources: pick.map((x) => x.s.name) });
  }
  return out;
}

export function StationsTab({ active }: { active: boolean }) {
  const [data, setData] = useState<{ stations: Station[]; latest: string } | null>(null);
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [metric, setMetric] = useState<Metric>("sum");

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/rain/stations", { cache: "no-store" });
      if (!r.ok) throw new Error();
      setData(await r.json());
      setStatus("ok");
    } catch { setStatus((s) => (s === "ok" ? "ok" : "error")); }
  }, []);
  useEffect(() => { load(); const id = setInterval(load, 10 * 60_000); return () => clearInterval(id); }, [load]);

  const points: Point[] = useMemo(() => (data ? [...data.stations, ...virtuals(data.stations)] : []), [data]);
  const real = data?.stations ?? [];
  const wetNow = real.filter((s) => (s.rain10 ?? 0) > 0).length;
  const top = [...real].filter((s) => s.sum != null).sort((a, b) => (b.sum ?? 0) - (a.sum ?? 0)).slice(0, 8);
  const temps = real.map((s) => s.temp).filter((t): t is number => t != null);
  const avgT = temps.length ? Math.round(temps.reduce((a, b) => a + b, 0) / temps.length) : null;

  // המפה
  const { ref, ctx } = useLeafletMap({ center: [31.75, 35.0], zoom: 7, minZoom: 6, maxZoom: 13 });
  const layer = useRef<Leaflet.LayerGroup | null>(null);
  const [zoom, setZoom] = useState(7);
  useEffect(() => { if (active && ctx) setTimeout(() => ctx.map.invalidateSize(), 50); }, [active, ctx]);
  useEffect(() => { if (!ctx) return; const f = () => setZoom(ctx.map.getZoom()); ctx.map.on("zoomend", f); return () => { ctx.map.off("zoomend", f); }; }, [ctx]);
  useEffect(() => {
    if (!ctx) return;
    const { L, map } = ctx;
    layer.current?.remove();
    const g = L.layerGroup();
    const size = zoom <= 7 ? 19 : zoom <= 9 ? 27 : 34;
    for (const p of points) {
      const v = valueOf(p, metric);
      const html = `<span class="st-pin${p.virtual ? " st-virtual" : ""}" style="background:${colorOf(v, metric)};width:${size}px;height:${size}px;font-size:${size <= 19 ? 8.5 : size <= 27 ? 10 : 11}px">${fmt(v, metric)}</span>`;
      const icon = L.divIcon({ html, className: "st-icon", iconSize: [size, size], iconAnchor: [size / 2, size / 2] });
      const rows = [
        ["גשם מחצות", p.sum == null ? "—" : `${p.sum} מ״מ`],
        ["גשם עכשיו", p.rain10 == null ? "—" : `${Math.round(p.rain10 * 60) / 10} מ״מ/שעה`],
        ["טמפרטורה", p.temp == null ? "—" : `${p.temp}°`],
        ["לחות", p.rh == null ? "—" : `${Math.round(p.rh)}%`],
        ["רוח", p.wind == null ? "—" : `${Math.round(p.wind * 3.6)} קמ״ש`],
      ].map(([k, val]) => `<tr><td>${k}</td><td><b>${val}</b></td></tr>`).join("");
      const head = p.virtual ? `${esc(p.name)} <small>· משוער</small>` : `${esc(p.name)}${p.height != null ? ` <small>· ${Math.round(p.height)} מ׳</small>` : ""}`;
      const foot = p.virtual ? `ממוצע משוקלל של: ${esc(p.sources?.join(", ") ?? "")}` : `${esc(p.owner)} · ${hm(p.at)}`;
      L.marker([p.lat, p.lon], { icon, zIndexOffset: p.virtual ? 0 : 100 }).bindPopup(`<div class="st-pop" dir="rtl"><h4>${head}</h4><table>${rows}</table><p>${foot}</p></div>`, { maxWidth: 240 }).addTo(g);
    }
    g.addTo(map);
    layer.current = g;
  }, [ctx, points, metric, zoom]);

  return (
    <div>
      <Card className="p-3">
        <Segmented<Metric> label="תצוגה" value={metric} onChange={setMetric} options={[{ v: "sum", label: "גשם מחצות" }, { v: "now", label: "גשם עכשיו" }, { v: "temp", label: "טמפרטורה" }]} />
        <dl className="mt-2 grid grid-cols-3 gap-1.5">
          {[
            ["תחנות מדידה", data ? String(real.length) : "—"],
            [metric === "temp" ? "טמפרטורה ממוצעת" : "יורד גשם עכשיו", metric === "temp" ? (avgT == null ? "—" : `${avgT}°`) : data ? `${wetNow} תחנות` : "—"],
            ["עודכן", data ? hm(data.latest) : "—"],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl bg-night px-2.5 py-2 text-center">
              <dt className="text-[11px] text-muted">{k}</dt>
              <dd className="tabular text-[15px] font-extrabold text-ink">{v}</dd>
            </div>
          ))}
        </dl>
      </Card>

      <Title sub={metric === "sum" ? "משקעים מצטברים מחצות (מ״מ)" : metric === "now" ? "עוצמת הגשם ב-10 הדקות האחרונות (מ״מ/שעה)" : "טמפרטורה עכשיו (°C)"}>מפת התחנות</Title>
      <section className="relative overflow-hidden rounded-[var(--radius-card)] border border-white/10 bg-[#0d2152] shadow-[0_18px_40px_-20px_rgba(0,0,0,0.6)]">
        <div ref={ref} className="h-[460px] w-full bg-[#1b1b1d]" aria-label="מפת תחנות המדידה — לחיצה על תחנה מציגה את הנתונים" />
        {status !== "ok" && <div className="pointer-events-none absolute inset-0 grid place-items-center text-[13px] text-white/75">{status === "loading" ? "טוען נתוני תחנות…" : "לא הצלחנו לטעון את נתוני התחנות. ננסה שוב בעוד כמה דקות."}</div>}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-white/10 px-3 py-2 text-[11px] text-white/75">
          {(metric === "sum" ? SUM_SCALE : metric === "now" ? NOW_SCALE : TEMP_SCALE).map(([t, c], i, a) => (
            <span key={t} className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: c }} />{metric === "temp" ? (i === 0 ? `עד ${a[1][0]}°` : `${t}°+`) : `${t}+`}</span>
          ))}
          <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full border border-white/70" />תחנה</span>
          <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-[2px] border border-dashed border-white/70" />משוערת</span>
        </div>
      </section>

      {top.length > 0 && (
        <>
          <Title sub="משקעים מצטברים מחצות">התחנות הגשומות</Title>
          <Card className="p-2">
            <ol className="flex flex-col">
              {top.map((s, i) => (
                <li key={s.id} className="flex items-center gap-2 rounded-xl px-2 py-1.5">
                  <span className="tabular w-5 text-center text-[13px] font-extrabold text-muted">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate text-[14px] font-bold text-ink">{s.name}</span>
                  {(s.rain10 ?? 0) > 0 && <span className="rounded-md bg-[#01d31c]/15 px-1.5 text-[11px] font-bold text-up">יורד עכשיו</span>}
                  <span className="h-2 w-20 shrink-0 overflow-hidden rounded-full bg-royal/[0.07]"><span className="block h-full rounded-full" style={{ width: `${((s.sum ?? 0) / (top[0].sum || 1)) * 100}%`, background: colorOf(s.sum, "sum") }} /></span>
                  <span className="tabular w-[72px] shrink-0 whitespace-nowrap text-left text-[14px] font-extrabold text-navy">{s.sum} מ״מ</span>
                </li>
              ))}
            </ol>
          </Card>
        </>
      )}

      <p className="mb-2 mt-4 text-[11.5px] leading-relaxed text-muted">
        מקור: השירות המטאורולוגי החקלאי של משרד החקלאות וביטחון המזון (meteo.moag.gov.il), כולל תחנות השירות המטאורולוגי. עיגול = תחנת מדידה; ריבוע מקווקו = תחנה משוערת ביישוב בלי תחנה במרחק 6 ק״מ — ממוצע משוקלל לפי מרחק של 3 התחנות הקרובות, עם לפחות תחנה אחת מצפון ואחת מדרום. מוצגות רק תחנות שדיווחו בשלוש השעות האחרונות; הנתונים מתעדכנים כל 10 דקות.
      </p>
    </div>
  );
}
