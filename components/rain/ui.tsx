"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { RAIN_SCALE } from "@/lib/rain-motion";
import { RAIN_PLACES, type RainPlace } from "@/lib/rain-places";

export const hm = (iso: string) => new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));

/** עוצמת גשם לתצוגה (הערכים מגיעים כ-float: 0.2000000298 → "0.2") */
export const fmtMm = (v: number) => (v < 10 ? String(Math.round(v * 10) / 10) : String(Math.round(v)));

/** צבע לפי עוצמת גשם (מ״מ/שעה) — הסולם של השירות המטאורולוגי */
export function rainColor(mm: number): string {
  let c = RAIN_SCALE[0].color;
  for (const s of RAIN_SCALE) if (mm >= s.mm) c = s.color;
  return c;
}

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`rounded-[var(--radius-card)] border border-royal/10 bg-white shadow-[0_14px_40px_-24px_rgba(19,48,110,.45)] ${className}`}>{children}</section>;
}

export function Title({ children, sub }: { children: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <h2 className="mb-2 mt-6 flex flex-wrap items-baseline gap-x-2 text-[19px] font-extrabold text-navy">
      {children}
      {sub && <span className="text-[12px] font-semibold text-muted">{sub}</span>}
    </h2>
  );
}

/** כפתורי בחירה מקטעיים (כמו בשאר הדפים) */
export function Segmented<T extends string>({ value, onChange, options, label, cols }: { value: T; onChange: (v: T) => void; options: { v: T; label: React.ReactNode }[]; label: string; cols?: number }) {
  return (
    <div role="tablist" aria-label={label} className={`${cols ? "grid" : "flex overflow-x-auto"} gap-1 rounded-xl bg-royal/[0.06] p-1`} style={cols ? { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` } : undefined}>
      {options.map((o) => (
        <button key={o.v} role="tab" type="button" aria-selected={value === o.v} onClick={() => onChange(o.v)} className={`flex-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[13px] font-bold transition-colors ${value === o.v ? "bg-white text-navy shadow-sm" : "text-royal"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** בחירת מיקום: ערים קבועות, חיפוש כל יישוב, והמיקום שלי. חלון צמוד לחלק הנראה של המסך (מעל המקלדת בטלפון) */
export function PlacePicker({ value, onChange, dark = false }: { value: RainPlace; onChange: (p: RainPlace) => void; dark?: boolean }) {
  const [open, setOpen] = useState(false);
  const [vv, setVv] = useState<{ top: number; height: number } | null>(null);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<RainPlace[]>([]);
  const [busy, setBusy] = useState(false);
  const [geoErr, setGeoErr] = useState<string | null>(null);

  useLayoutEffect(() => {
    if (!open) return;
    const v = window.visualViewport;
    const fit = () => setVv({ top: v?.offsetTop ?? 0, height: v?.height ?? window.innerHeight });
    fit();
    const root = document.documentElement, prev = root.style.overflow;
    root.style.overflow = "hidden";
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    v?.addEventListener("resize", fit); v?.addEventListener("scroll", fit); document.addEventListener("keydown", key);
    return () => { root.style.overflow = prev; v?.removeEventListener("resize", fit); v?.removeEventListener("scroll", fit); document.removeEventListener("keydown", key); };
  }, [open]);

  useEffect(() => {
    const t = q.trim();
    setResults([]);
    if (t.length < 2) { setBusy(false); return; }
    setBusy(true);
    let live = true;
    const id = setTimeout(async () => {
      try {
        const r = await fetch(`/api/places?q=${encodeURIComponent(t)}`);
        const list = r.ok ? ((await r.json()) as { name: string; lat: number; lon: number }[]) : [];
        if (live) setResults(list.map((p) => ({ name: p.name, lat: p.lat, lon: p.lon })));
      } catch { /* ignore */ }
      if (live) setBusy(false);
    }, 300);
    return () => { live = false; clearTimeout(id); };
  }, [q]);

  const pick = (p: RainPlace) => { setOpen(false); setQ(""); onChange(p); };
  const geo = () => {
    setGeoErr(null);
    if (!navigator.geolocation) { setGeoErr("הדפדפן לא תומך במיקום"); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => pick({ name: "המיקום שלי", lat: Math.round(pos.coords.latitude * 1e4) / 1e4, lon: Math.round(pos.coords.longitude * 1e4) / 1e4 }),
      () => setGeoErr("לא התקבלה הרשאה למיקום"),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600_000 },
    );
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[14px] font-bold ${dark ? "border border-white/30 bg-white/10 text-white" : "border border-royal/15 bg-royal/[0.05] text-navy"}`}
        aria-label={`מיקום: ${value.name}. לחץ לשינוי`}
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4 text-gold" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10zM12 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4z" /></svg>
        {value.name}
        <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="m6 9 6 6 6-6" /></svg>
      </button>
      {open && vv && createPortal(
        <div className="fixed inset-0 z-[70]" dir="rtl">
          <button type="button" aria-label="סגירה" onClick={() => setOpen(false)} className="absolute inset-0 bg-[#0b1a3f]/45 backdrop-blur-[2px]" />
          <div role="dialog" aria-label="בחירת מיקום" className="absolute inset-x-3 mx-auto flex max-w-[420px] flex-col overflow-hidden rounded-2xl bg-white text-ink shadow-[0_24px_60px_-20px_rgba(11,26,63,0.7)]" style={{ top: vv.top + 10, maxHeight: vv.height - 20 }}>
            <div className="shrink-0 border-b border-line p-3">
              <div className="mb-2 flex items-center justify-between">
                <label htmlFor="rain-q" className="text-[13px] font-bold text-navy">בחירת מיקום · או חיפוש כל יישוב</label>
                <button type="button" onClick={() => setOpen(false)} aria-label="סגירה" className="grid h-8 w-8 place-items-center rounded-full bg-royal/[0.07] text-[18px] leading-none text-navy">×</button>
              </div>
              <input id="rain-q" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && results[0]) { e.preventDefault(); pick(results[0]); } }} enterKeyHint="search" autoComplete="off" placeholder="הקלידו שם של עיר או יישוב" className="w-full rounded-xl border border-line bg-white px-3 py-2.5 text-[16px] outline-none focus:border-royal" />
              <p role="status" className="min-h-[18px] px-1 pt-1 text-[12px] font-semibold text-muted">{busy ? "מחפש…" : q.trim().length >= 2 && !results.length ? `לא נמצא יישוב בשם „${q.trim()}“` : ""}</p>
            </div>
            <div className="min-h-0 overflow-y-auto overscroll-contain p-3 pt-1">
              <ul>{results.map((p) => <li key={`${p.lat},${p.lon}`}><button type="button" onClick={() => pick(p)} className="w-full rounded-lg px-2 py-2.5 text-right text-[15px] font-semibold hover:bg-royal/[0.06]">{p.name}</button></li>)}</ul>
              <button type="button" onClick={geo} className="mb-2 flex w-full items-center gap-2 rounded-xl bg-royal/[0.06] px-3 py-2.5 text-right text-[15px] font-bold text-royal">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /><circle cx="12" cy="12" r="8" /></svg>
                המיקום שלי
              </button>
              {geoErr && <p className="mb-2 px-1 text-[12px] font-semibold text-down">{geoErr}</p>}
              <div className="grid grid-cols-2 gap-1">
                {RAIN_PLACES.map((p) => (
                  <button key={p.name} type="button" onClick={() => pick(p)} aria-pressed={value.name === p.name} className={`rounded-lg px-2 py-2 text-right text-[15px] ${value.name === p.name ? "bg-royal/10 font-bold text-royal" : "hover:bg-royal/[0.06]"}`}>{p.name}</button>
                ))}
              </div>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
