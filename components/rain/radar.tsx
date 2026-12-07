"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import { decodeFrame, FRAME_MINUTES, motionVector, RADAR_BOUNDS, RADAR_SIZE, RAIN_SCALE, rainWindow, sampleAt, shiftedBounds, type Motion } from "@/lib/rain-motion";
import { DEFAULT_RAIN_PLACE, RAIN_PLACES, type RainPlace } from "@/lib/rain-places";
import { useLeafletMap } from "./leaflet-map";
import { Card, PlacePicker, Title, fmtMm, hm, rainColor } from "./ui";

/**
 * מכ״ם גשם: שעה אחורה (פריים כל 5 דקות, השירות המטאורולוגי) + תחזית לשעה קדימה (הזזת הפריים האחרון לאורך וקטור התנועה),
 * "גשם אצלי" לנקודה שנבחרה, וקטור תנועת העננים ומקרא.
 */

type Frame = { stamp: string; time: string; url: string };
type Step = { kind: "past" | "now" | "fc"; time: number; label: string; frame?: Frame; k?: number };

const PAST = 12; // שעה אחורה
const AHEAD = 12; // שעה קדימה
const REFRESH_MS = 2 * 60_000;

async function decode(url: string): Promise<Float32Array> {
  const blob = await (await fetch(url)).blob();
  const bmp = await createImageBitmap(blob);
  const c = document.createElement("canvas");
  c.width = RADAR_SIZE; c.height = RADAR_SIZE;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(bmp, 0, 0, RADAR_SIZE, RADAR_SIZE);
  return decodeFrame(g.getImageData(0, 0, RADAR_SIZE, RADAR_SIZE).data);
}

export function RadarTab({ active }: { active: boolean }) {
  const [frames, setFrames] = useState<Frame[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [decoded, setDecoded] = useState<Map<string, Float32Array>>(new Map());
  const [motion, setMotion] = useState<Motion | null | undefined>(undefined); // undefined = מחשב
  const [idx, setIdx] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [place, setPlace] = useState<RainPlace>(DEFAULT_RAIN_PLACE);
  const [fetchedAt, setFetchedAt] = useState<number>(0);
  const [now, setNow] = useState(() => Date.now());
  const userPicked = useRef(false);

  // רשימת הפריימים — בטעינה, כל 2 דקות ובחזרה לדף
  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/rain/radar", { cache: "no-store" });
      if (!r.ok) throw new Error();
      const d = (await r.json()) as { frames: Frame[] };
      setFrames((prev) => (prev.at(-1)?.stamp === d.frames.at(-1)?.stamp ? prev : d.frames.slice(-PAST)));
      setFetchedAt(Date.now());
      setError(null);
    } catch {
      setError("לא הצלחנו לטעון את המכ״ם מהשירות המטאורולוגי. ננסה שוב בעוד רגע.");
    }
  }, []);
  useEffect(() => {
    load();
    const id = setInterval(load, REFRESH_MS);
    const vis = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", vis);
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => { clearInterval(id); clearInterval(t); document.removeEventListener("visibilitychange", vis); };
  }, [load]);

  // פענוח הפריימים (לדגימת נקודה ולחישוב התנועה) — רק חדשים
  useEffect(() => {
    if (!frames.length) return;
    let alive = true;
    (async () => {
      const next = new Map(decoded);
      for (const f of frames) if (!next.has(f.stamp)) { try { next.set(f.stamp, await decode(f.url)); } catch { /* פריים פגום — מדלגים */ } }
      for (const k of [...next.keys()]) if (!frames.some((f) => f.stamp === k)) next.delete(k);
      if (!alive) return;
      setDecoded(next);
      // וקטור התנועה מ-4 הפריימים האחרונים
      setMotion(undefined);
      setTimeout(() => {
        const last4 = frames.slice(-4).map((f) => next.get(f.stamp)).filter((x): x is Float32Array => !!x);
        if (alive) setMotion(last4.length >= 2 ? motionVector(last4) : null);
      }, 30);
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frames]);

  // ציר הזמן: שעה אחורה, "עכשיו" (הפריים האחרון), ושעה קדימה (אם יש וקטור)
  const steps: Step[] = useMemo(() => {
    if (!frames.length) return [];
    const out: Step[] = frames.map((f, i) => ({ kind: i === frames.length - 1 ? "now" : "past", time: Date.parse(f.time), label: hm(f.time), frame: f }));
    const last = Date.parse(frames.at(-1)!.time);
    if (motion) for (let k = 1; k <= AHEAD; k++) out.push({ kind: "fc", time: last + k * FRAME_MINUTES * 60_000, label: hm(new Date(last + k * FRAME_MINUTES * 60_000).toISOString()), k });
    return out;
  }, [frames, motion]);
  const nowIdx = steps.findIndex((s) => s.kind === "now");
  useEffect(() => { if (!userPicked.current || idx >= steps.length) setIdx(nowIdx); }, [nowIdx, steps.length, idx]);
  const cur = steps[idx];

  // ניגון
  useEffect(() => {
    if (!playing || !steps.length) return;
    const id = setInterval(() => setIdx((i) => (i + 1) % steps.length), 650);
    return () => clearInterval(id);
  }, [playing, steps.length]);

  // המפה
  const { ref, ctx } = useLeafletMap({ center: [31.75, 35.0], zoom: 7, minZoom: 6, maxZoom: 12 });
  const overlays = useRef<Map<string, Leaflet.ImageOverlay>>(new Map());
  const fcOverlay = useRef<Leaflet.ImageOverlay | null>(null);
  const pin = useRef<Leaflet.CircleMarker | null>(null);
  useEffect(() => { if (active && ctx) setTimeout(() => ctx.map.invalidateSize(), 50); }, [active, ctx]);

  // גובה המפה: כל הכרטיס (גשם אצלי, מפה, ציר זמן ומקרא) נכנס במסך הראשון
  const cardRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const card = cardRef.current;
    if (!card || !active) return;
    const fit = () => {
      const mapEl = card.querySelector<HTMLElement>(".rain-map-h");
      const c = card.getBoundingClientRect();
      if (!mapEl || !c.height) return;
      const m = mapEl.getBoundingClientRect();
      card.style.setProperty("--rain-map-off", `${Math.round(m.top + window.scrollY + (c.bottom - m.bottom) + 12)}px`);
      ctx?.map.invalidateSize();
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(card);
    window.addEventListener("resize", fit);
    return () => { ro.disconnect(); window.removeEventListener("resize", fit); };
  }, [active, ctx]);

  // שכבות המכ״ם: כל הפריימים נטענים מראש ומוחלפים בשקיפות (בלי הבהוב)
  useEffect(() => {
    if (!ctx) return;
    const { L, map } = ctx;
    for (const f of frames) if (!overlays.current.has(f.stamp)) overlays.current.set(f.stamp, L.imageOverlay(f.url, RADAR_BOUNDS, { opacity: 0, interactive: false, className: "radar-frame" }).addTo(map));
    for (const [k, o] of overlays.current) if (!frames.some((f) => f.stamp === k)) { o.remove(); overlays.current.delete(k); }
    const last = frames.at(-1);
    if (last) {
      fcOverlay.current?.remove();
      fcOverlay.current = L.imageOverlay(last.url, RADAR_BOUNDS, { opacity: 0, interactive: false, className: "radar-frame" }).addTo(map);
    }
  }, [ctx, frames]);
  useEffect(() => {
    if (!ctx || !cur) return;
    for (const [k, o] of overlays.current) o.setOpacity(cur.frame && cur.frame.stamp === k ? 0.85 : 0);
    if (fcOverlay.current) {
      if (cur.kind === "fc" && motion && cur.k) {
        fcOverlay.current.setBounds(ctx.L.latLngBounds(shiftedBounds(motion.eastPx * cur.k, motion.northPx * cur.k)));
        fcOverlay.current.setOpacity(0.85 - cur.k * 0.025); // ככל שרחוק יותר — פחות ודאי
      } else fcOverlay.current.setOpacity(0);
    }
  }, [ctx, cur, motion]);

  // הנקודה שנבחרה
  useEffect(() => {
    if (!ctx) return;
    const { L, map } = ctx;
    pin.current?.remove();
    pin.current = L.circleMarker([place.lat, place.lon], { radius: 7, color: "#13306e", weight: 2.5, fillColor: "#ffd23f", fillOpacity: 1, pane: "markerPane" }).addTo(map).bindTooltip(place.name, { permanent: true, direction: "top", offset: [0, -8], className: "rain-pin" });
  }, [ctx, place]);

  // גשם בנקודה: שעה אחורה + שעה קדימה
  const series = useMemo(() => steps.map((s) => {
    if (s.frame) { const f = decoded.get(s.frame.stamp); return f ? sampleAt(f, place.lat, place.lon) : null; }
    const last = frames.at(-1) && decoded.get(frames.at(-1)!.stamp);
    return last && motion && s.k ? sampleAt(last, place.lat, place.lon, { eastPx: motion.eastPx * s.k, northPx: motion.northPx * s.k }) : null;
  }), [steps, decoded, place, motion, frames]);

  const latest = frames.at(-1);
  const age = latest ? Math.max(0, Math.round((now - Date.parse(latest.time)) / 60_000)) : null;

  const rs = rainStatus(place, steps, series, nowIdx, motion);
  // נגיעה בכל מקום על הפס קופצת לזמן הזה, וגרירה ממשיכה גם מחוץ לעיגול (בטלפון המחוון המקורי מגיב רק לגרירת העיגול)
  const seek = (e: React.PointerEvent<HTMLInputElement>) => {
    if (steps.length < 2) return;
    const r = e.currentTarget.getBoundingClientRect(), pad = 15; // חצי עיגול: קצות הפס
    const t = Math.min(1, Math.max(0, (e.clientX - r.left - pad) / (r.width - pad * 2)));
    userPicked.current = true; setPlaying(false); setIdx(Math.round(t * (steps.length - 1)));
  };
  const timeline = (
    <div className="flex items-center gap-2 px-3 pb-2 pt-1.5">
        <button
          type="button"
          onClick={() => { userPicked.current = true; if (!playing && idx === steps.length - 1) setIdx(0); setPlaying((p) => !p); }}
          aria-label={playing ? "עצירה" : "ניגון"}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gold text-navy shadow-[0_6px_16px_-6px_rgba(0,0,0,.5)]"
        >
          {playing ? <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg> : <svg viewBox="0 0 24 24" className="h-5 w-5 -scale-x-100" fill="currentColor" aria-hidden><path d="M7 5v14l11-7z" /></svg>}
        </button>
        <div className="min-w-0 flex-1">
          <input
            type="range"
            min={0}
            max={Math.max(0, steps.length - 1)}
            value={Math.max(0, idx)}
            onChange={(e) => { userPicked.current = true; setPlaying(false); setIdx(Number(e.target.value)); }}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); seek(e); }}
            onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) seek(e); }}
            aria-label="בחירת זמן"
            dir="ltr"
            className="rain-range -my-2 w-full"
            style={{ ["--now" as string]: `${steps.length > 1 ? (nowIdx / (steps.length - 1)) * 100 : 100}%` }}
          />
          <div dir="ltr" className="mt-0.5 flex justify-between text-[11px] text-white/60">
            <span className="tabular">{steps[0]?.label}</span>
            <span className="tabular font-bold text-white/85">עכשיו {steps[nowIdx]?.label}</span>
            <span className="tabular text-gold">{motion ? steps.at(-1)?.label : motion === undefined ? "מחשב תחזית…" : "אין תחזית"}</span>
          </div>
        </div>
      </div>
  );

  return (
    <div>
      {error && <p role="alert" className="mb-3 rounded-xl bg-down/10 px-3 py-2 text-[13px] font-semibold text-down">{error}</p>}

      <h2 className="mb-1.5 flex items-baseline gap-2 px-1 text-[16px] font-extrabold leading-tight text-navy">
        מכ״ם גשם
        <span className="truncate text-[11.5px] font-semibold text-muted">{latest ? `השירות המטאורולוגי · צולם ${hm(latest.time)}${age != null ? ` · לפני ${age} דק׳` : ""}` : "השירות המטאורולוגי"}</span>
      </h2>
      <section ref={cardRef} className="overflow-hidden rounded-[var(--radius-card)] border border-white/10 bg-[#0d2152] text-white shadow-[0_18px_40px_-20px_rgba(0,0,0,0.6)]">
        {/* מצב הפריים הנוכחי + בחירת עיר */}
        <div className="flex items-center justify-between gap-2 px-3 pb-1.5 pt-2">
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12.5px] font-extrabold ${cur?.kind === "fc" ? "bg-gold text-navy" : cur?.kind === "now" ? "bg-white/12 text-white" : "bg-white/8 text-white/85"}`}>
            {cur?.kind === "now" && <span className="live-dot h-1.5 w-1.5 rounded-full bg-up" />}
            {cur ? (cur.kind === "fc" ? `תחזית · ${cur.label} (+${(cur.k ?? 0) * FRAME_MINUTES} דק׳)` : cur.kind === "now" ? `עכשיו · ${cur.label}` : `לפני ${Math.round((Date.parse(latest!.time) - cur.time) / 60_000)} דק׳ · ${cur.label}`) : "טוען…"}
          </span>
          <PlacePicker value={place} onChange={setPlace} dark />
        </div>
        {/* גשם אצלי: מתי היה ומתי יהיה */}
        <RainStatusLine rs={rs} />
        {/* גרף הגשם בנקודה: שעה אחורה ושעה קדימה */}
        <div className="px-3 pb-2.5">
          <RainBars rs={rs} steps={steps} series={series} nowIdx={nowIdx} cur={idx} />
          <div dir="ltr" className="mt-0.5 flex justify-between text-[10.5px] text-white/60">
            <span className="tabular">{steps[0]?.label}</span>
            <span className="font-bold text-white/85">עכשיו</span>
            <span className="tabular text-gold">{steps.length > nowIdx + 1 ? steps.at(-1)?.label : ""}</span>
          </div>
        </div>
        <div className="relative">
          <div ref={ref} className="rain-map-h w-full bg-[#1b1b1d]" aria-label="מפת מכ״ם הגשם — גררו להזזה, צבטו לזום" />
          {!frames.length && !error && <div className="pointer-events-none absolute inset-0 grid place-items-center text-[13px] text-white/70">טוען את המכ״ם…</div>}
        </div>
        {/* ציר הזמן */}
        {timeline}
        <Legend />
      </section>
      <p className="mt-1.5 px-1 text-[11.5px] text-muted">
        גשם אצלי: עוצמת הגשם ב{place.name} שעה אחורה ושעה קדימה (לפי תנועת העננים){fetchedAt ? ` · נבדק ${hm(new Date(fetchedAt).toISOString())} · מתעדכן כל 2 דק׳` : ""}
      </p>

      <Title sub="קורלציה בין 4 הפריימים האחרונים, על גשם חזק מ-4 מ״מ/שעה">וקטור תנועת העננים</Title>
      <MotionCard motion={motion} />
    </div>
  );
}

/* ---------------- גשם אצלי ---------------- */

type RainStatus = { head: string; sub: string; tone: "rain" | "soon" | "dry" | "wait"; arriveIdx: number; passIdx: number };

function rainStatus(place: RainPlace, steps: Step[], series: (number | null)[], nowIdx: number, motion: Motion | null | undefined): RainStatus {
  const nowV = series[nowIdx] ?? null;
  // מתי הגשם יגיע ומתי יחלוף — תנועה ליניארית של ענני הגשם בשעה הקרובה
  const w = nowV == null ? null : rainWindow(nowV, motion ? series.slice(nowIdx + 1).map((v) => v ?? 0) : []);
  const at = (min: number) => steps[nowIdx + min / FRAME_MINUTES]?.label;
  let head: string, sub: string, tone: RainStatus["tone"];
  if (!w) { head = "טוען…"; sub = ""; tone = "wait"; }
  else if (w.state === "raining") {
    head = `יורד גשם עכשיו ב${place.name}`;
    sub = `כ-${fmtMm(nowV!)} מ״מ/שעה · ${!motion ? (motion === undefined ? "מחשב מתי יחלוף…" : "אין תחזית לשעה הקרובה") : w.endsIn != null ? `יחלוף בעוד כ-${w.endsIn} דק׳ (${at(w.endsIn)})` : "צפוי להימשך גם בשעה הקרובה"}`;
    tone = "rain";
  } else if (w.state === "coming") {
    head = `גשם צפוי ב${place.name} בעוד כ-${w.startsIn} דק׳`;
    sub = `מגיע ב-${at(w.startsIn)} · עד ${fmtMm(w.peak)} מ״מ/שעה · ${w.endsIn != null ? `יחלוף ב-${at(w.endsIn)}` : "לא יחלוף בשעה הקרובה"}`;
    tone = "soon";
  } else {
    head = `אין גשם עכשיו ב${place.name}`;
    sub = motion ? "ולא צפוי גשם בשעה הקרובה לפי תנועת העננים" : motion === undefined ? "מחשב את התחזית לשעה הקרובה…" : "אין מספיק גשם חזק לחישוב תנועה — אין תחזית לשעה הקרובה";
    tone = motion === undefined ? "wait" : "dry";
  }
  return {
    head, sub, tone,
    arriveIdx: w?.state === "coming" ? nowIdx + w.startsIn / FRAME_MINUTES : -1,
    passIdx: w && w.state !== "dry" && w.endsIn != null ? nowIdx + w.endsIn / FRAME_MINUTES : -1,
  };
}

/** שורת "גשם אצלי": האם יורד, מתי יגיע ומתי יחלוף */
function RainStatusLine({ rs }: { rs: RainStatus }) {
  return (
    <div className="flex items-center gap-2.5 px-3 pb-2">
      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${rs.tone === "rain" ? "bg-[#01d31c]/25" : rs.tone === "soon" ? "bg-gold/30" : "bg-white/12"}`} aria-hidden>
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke={rs.tone === "soon" ? "#ffd23f" : "white"} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M7 15h10a4 4 0 0 0 .6-8A6 6 0 0 0 6 6.5 4.3 4.3 0 0 0 7 15z" />
          {rs.tone !== "dry" && <path d="M8 18l-1 3M12 18l-1 3M16 18l-1 3" />}
        </svg>
      </span>
      <div className="min-w-0" aria-live="polite">
        <p className="text-[16px] font-black leading-tight">{rs.head}</p>
        {rs.sub && <p className="text-[12px] leading-snug text-white/75">{rs.sub}</p>}
      </div>
    </div>
  );
}

/** עוצמת הגשם בנקודה לאורך הזמן — עמודה לכל צעד בציר, מעל המחוון */
function RainBars({ rs, steps, series, nowIdx, cur }: { rs: RainStatus; steps: Step[]; series: (number | null)[]; nowIdx: number; cur: number }) {
  if (!steps.length) return null;
  const max = Math.max(1, ...series.map((v) => v ?? 0));
  const { arriveIdx: a, passIdx: p } = rs;
  // מגיע וחולף קרובים — תווית אחת, כדי שלא יעלו זו על זו
  const marks: { i: number; text: string; gold: boolean }[] =
    a >= 0 && p >= 0 && p - a < 5 ? [{ i: a, text: `מגיע ${steps[a]?.label} · חולף ${steps[p]?.label}`, gold: true }]
    : [...(a >= 0 ? [{ i: a, text: `מגיע ${steps[a]?.label}`, gold: true }] : []), ...(p >= 0 ? [{ i: p, text: `חולף ${steps[p]?.label}`, gold: false }] : [])];
  return (
    <div>
      <div dir="ltr" className="relative h-4 text-[10px] font-bold">
        {marks.map((m) => {
          const pos = ((m.i + 0.5) / steps.length) * 100;
          // תווית ליד הקצה נצמדת פנימה כדי לא לחרוג מהכרטיס
          const shift = pos > 80 ? "-translate-x-full" : pos < 20 ? "" : "-translate-x-1/2";
          return (
            <span key={m.text} className={`absolute top-0 ${shift} whitespace-nowrap rounded px-1 leading-4 ${m.gold ? "bg-gold text-navy" : "bg-white/90 text-navy"}`} style={{ left: `${pos}%` }}>
              {m.text}
            </span>
          );
        })}
      </div>
      <div dir="ltr" className="mt-0.5 flex h-8 items-end gap-[2px]" aria-label="עוצמת הגשם בנקודה שנבחרה, שעה אחורה ושעה קדימה">
        {steps.map((s, i) => {
          const v = series[i] ?? 0;
          const h = v > 0 ? Math.max(14, (Math.log1p(v) / Math.log1p(max)) * 100) : 8;
          const mark = i === nowIdx || i === rs.arriveIdx || i === rs.passIdx;
          return (
            <span key={`${s.label}-${i}`} title={`${s.label}: ${v ? `${fmtMm(v)} מ״מ/שעה` : "ללא גשם"}`} className={`flex-1 rounded-t-[3px] ${s.kind === "fc" ? "opacity-80" : ""} ${mark ? "outline outline-2 outline-gold" : ""} ${i === cur ? "ring-2 ring-white" : ""}`} style={{ height: `${h}%`, background: v > 0 ? rainColor(v) : "rgb(255 255 255 / 0.18)" }} />
          );
        })}
      </div>
    </div>
  );
}

/* ---------------- וקטור התנועה ---------------- */

function MotionCard({ motion }: { motion: Motion | null | undefined }) {
  if (motion === undefined) return <Card className="p-4 text-[13px] text-muted">מחשב את תנועת העננים…</Card>;
  if (!motion) return <Card className="p-4 text-[13.5px] text-muted">אין כרגע מספיק גשם חזק במכ״ם כדי לחשב את כיוון התנועה — ולכן אין תחזית קצרת טווח.</Card>;
  const cells: [string, string][] = [
    ["מזרחה בכל 5 דק׳", `${motion.eastKm.toFixed(1)} ק״מ`],
    ["צפונה בכל 5 דק׳", `${motion.northKm.toFixed(1)} ק״מ`],
    ["מהירות", `${Math.round(motion.speedKmh)} קמ״ש`],
    ["כיוון", `${motion.direction} · ${Math.round(motion.bearing)}°`],
  ];
  return (
    <Card className="p-3">
      <div className="flex items-center gap-3">
        {/* מצפן: החץ מצביע לאן הגשם נע */}
        <svg viewBox="0 0 100 100" className="h-[104px] w-[104px] shrink-0" aria-label={`הגשם נע ${motion.direction}`}>
          <circle cx="50" cy="50" r="46" fill="#f3f6fc" stroke="rgb(29 74 168 / .15)" strokeWidth="2" />
          {["צ", "מז", "ד", "מע"].map((t, i) => (
            <text key={t} x={50 + 36 * Math.sin((i * Math.PI) / 2)} y={50 - 36 * Math.cos((i * Math.PI) / 2) + 4} textAnchor="middle" fontSize="10" fontWeight="700" fill="#55637f">{t}</text>
          ))}
          <g transform={`rotate(${motion.bearing} 50 50)`}>
            <path d="M50 16 L60 52 L50 46 L40 52 Z" fill="#13306e" />
            <path d="M50 84 L56 52 L50 56 L44 52 Z" fill="#ffd23f" />
          </g>
          <circle cx="50" cy="50" r="4" fill="#ffd23f" stroke="#13306e" strokeWidth="2" />
        </svg>
        <dl className="grid flex-1 grid-cols-2 gap-1.5">
          {cells.map(([k, v]) => (
            <div key={k} className="rounded-xl bg-night px-2.5 py-2">
              <dt className="text-[11px] text-muted">{k}</dt>
              <dd className="tabular text-[15px] font-extrabold text-ink">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
      <p className="mt-2 px-1 text-[11.5px] leading-relaxed text-faint">
        בפיקסלים: {motion.eastPx.toFixed(1)} מזרחה, {motion.northPx.toFixed(1)} צפונה (שלילי = מערבה/דרומה), מ-{motion.pairs} זוגות פריימים. פיקסל הוא כ-0.6 ק״מ. התחזית מזיזה את הפריים האחרון לאורך הווקטור — מתאים לשעה הקרובה, ולא מביאה בחשבון התחזקות או היחלשות של הגשם.
      </p>
    </Card>
  );
}

function Legend() {
  return (
    <div className="flex items-center gap-2 border-t border-white/10 px-3 py-2">
      <p className="shrink-0 text-[11px] font-semibold leading-tight text-white/65">עוצמה<br />מ״מ/שעה</p>
      <div dir="ltr" className="flex flex-1 overflow-hidden rounded-md">
        {RAIN_SCALE.map((c) => (
          <span key={c.mm} className="flex-1 py-1 text-center text-[9.5px] font-bold leading-none" style={{ background: c.color, color: c.mm >= 9 && c.mm <= 30 ? "#13306e" : "white" }}>{c.mm}</span>
        ))}
      </div>
    </div>
  );
}
