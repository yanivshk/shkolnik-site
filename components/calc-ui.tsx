"use client";

import { useEffect, useId, useRef, useState } from "react";

/**
 * רכיבי מחשבונים: סליידר גדול ונוח לאגודל עם שדה מספר לעריכה, מתג מקטעים, צעד +/−, מתג הפעלה,
 * כרטיס תוצאה ופס הרכב. עיצוב אחיד לכל המחשבונים.
 */

export const nis = (n: number, digits = 0) => `₪${Math.round(n * 10 ** digits) / 10 ** digits === 0 ? "0" : n.toLocaleString("he-IL", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
export const pct = (n: number, digits = 1) => `${(n * 100).toLocaleString("he-IL", { minimumFractionDigits: 0, maximumFractionDigits: digits })}%`;

/** סליידר + שדה מספר. בעברית: המינימום מימין, המילוי גדל משמאל לימין-לשמאל */
export function SliderField({ label, value, onChange, min, max, step, unit, hint, presets, presetsRow, digits = 0 }: {
  label: string; value: number; onChange: (v: number) => void; min: number; max: number; step: number;
  unit: "₪" | "%" | "שנים" | "חודשים" | "ימים" | "נק׳"; hint?: string; presets?: { label: string; value: number }[]; presetsRow?: boolean; digits?: number; // presetsRow: כל הכפתורים בשורה אחת ברוחב שווה
}) {
  const id = useId();
  const [text, setText] = useState(String(value));
  const editing = useRef(false);
  useEffect(() => { if (!editing.current) setText(fmtInput(value, digits)); }, [value, digits]);
  const p = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));
  // רק ספרות (ונקודה עשרונית) נחשבות; טקסט אחר או שדה ריק לא משנים את הערך. תקרה: פי 20 מהסליידר
  const commit = (s: string) => {
    const clean = s.replace(/[^\d.]/g, "");
    if (!/\d/.test(clean)) return;
    const n = Number(clean);
    if (Number.isFinite(n)) onChange(Math.min(max * 20, Math.max(0, n)));
  };
  return (
    <div className="rounded-[22px] border border-line bg-white p-4 shadow-[0_8px_24px_-18px_rgba(19,48,110,.45)]">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-[15px] font-black text-navy">{label}</label>
        <span className="flex items-center gap-1.5 rounded-2xl bg-royal/[0.06] px-3 py-1.5 ring-1 ring-royal/10 focus-within:ring-2 focus-within:ring-royal/50">
          {unit === "₪" && <span className="text-[15px] font-black text-royal">₪</span>}
          <input
            id={id}
            inputMode="decimal"
            value={text}
            onFocus={(e) => { editing.current = true; e.currentTarget.select(); }}
            onChange={(e) => { setText(e.target.value); commit(e.target.value); }}
            onBlur={() => { editing.current = false; setText(fmtInput(value, digits)); }}
            className="tabular w-[92px] bg-transparent text-left text-[19px] font-black text-navy outline-none"
            dir="ltr"
            aria-label={`${label} (${unit})`}
          />
          {unit !== "₪" && <span className="text-[13px] font-bold text-muted">{unit}</span>}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={Math.min(max, Math.max(min, value))}
        onChange={(e) => onChange(Number(e.target.value))}
        className="calc-range mt-3 w-full"
        style={{ ["--p" as string]: `${p}%` }}
        aria-label={label}
      />
      <div className="mt-0.5 flex justify-between text-[11.5px] font-bold text-muted/80">
        <span>{fmtEnd(min, unit)}</span>
        <span>{fmtEnd(max, unit)}</span>
      </div>
      {presets && (
        <div className={`mt-2.5 flex gap-1.5 ${presetsRow ? "" : "flex-wrap"}`}>
          {presets.map((pr) => (
            <button key={pr.label} type="button" onClick={() => onChange(pr.value)}
              className={`rounded-full py-1.5 text-[13px] ${presetsRow ? "tabular min-w-0 flex-1 px-0" : "px-3"} font-bold transition-colors ${pr.value === value ? "bg-royal text-white shadow-[0_4px_12px_-6px_rgba(29,74,168,.9)]" : "bg-royal/[0.06] text-royal active:bg-royal/15"}`}>
              {pr.label}
            </button>
          ))}
        </div>
      )}
      {hint && <p className="mt-2 text-[12.5px] leading-relaxed text-muted">{hint}</p>}
    </div>
  );
}

const fmtInput = (v: number, digits: number) => (Math.round(v * 10 ** digits) / 10 ** digits).toLocaleString("en-US", { maximumFractionDigits: digits });
const fmtEnd = (v: number, unit: string) => (unit === "₪" ? `₪${v.toLocaleString("he-IL")}` : `${v.toLocaleString("he-IL")} ${unit}`);

/** מתג מקטעים (שני-שלושה מצבים) — ה"גלולה" זזה אל הבחירה */
export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string }) {
  const i = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div role="radiogroup" aria-label={label} className="relative grid rounded-2xl bg-royal/[0.07] p-1" style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}>
      <span aria-hidden className="absolute inset-y-1 rounded-xl bg-white shadow-[0_4px_14px_-6px_rgba(19,48,110,.5)] ring-1 ring-royal/10 transition-[right] duration-200 ease-out"
        style={{ width: `calc((100% - 8px) / ${options.length})`, right: `calc(4px + (100% - 8px) / ${options.length} * ${i})` }} />
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} onClick={() => onChange(o.value)}
          className={`relative z-[1] rounded-xl px-2 py-2.5 text-[14.5px] font-black transition-colors ${o.value === value ? "text-royal" : "text-muted"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** צעד: − ערך + */
export function Stepper({ label, value, onChange, min, max, step, format, hint }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; step: number; format: (v: number) => string; hint?: string }) {
  const btn = "grid h-11 w-11 place-items-center rounded-2xl bg-royal/[0.07] text-[22px] font-black text-royal transition active:scale-95 active:bg-royal/15 disabled:opacity-35";
  return (
    <div className="flex items-center justify-between gap-3">
      <span>
        <span className="block text-[14.5px] font-black text-navy">{label}</span>
        {hint && <span className="block text-[12px] text-muted">{hint}</span>}
      </span>
      <span className="flex items-center gap-2">
        <button type="button" className={btn} onClick={() => onChange(Math.min(max, +(value + step).toFixed(4)))} disabled={value >= max} aria-label={`הוספה: ${label}`}>+</button>
        <span className="tabular min-w-[52px] text-center text-[19px] font-black text-navy" aria-live="polite">{format(value)}</span>
        <button type="button" className={btn} onClick={() => onChange(Math.max(min, +(value - step).toFixed(4)))} disabled={value <= min} aria-label={`הפחתה: ${label}`}>−</button>
      </span>
    </div>
  );
}

/** מתג הפעלה/כיבוי */
export function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="flex w-full items-center justify-between gap-3 text-right">
      <span>
        <span className="block text-[14.5px] font-black text-navy">{label}</span>
        {hint && <span className="block text-[12px] text-muted">{hint}</span>}
      </span>
      <span className={`relative h-8 w-[54px] shrink-0 rounded-full transition-colors duration-200 ${checked ? "bg-royal" : "bg-royal/15"}`}>
        <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,.25)] transition-[right] duration-200 ${checked ? "right-[26px]" : "right-1"}`} />
      </span>
    </button>
  );
}

/** כרטיס לקבוצת הגדרות */
export function Panel({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-[22px] border border-line bg-white p-4 shadow-[0_8px_24px_-18px_rgba(19,48,110,.45)] ${className}`}>{children}</div>;
}

/** תוצאה ראשית — כרטיס כחול עם מספר גדול */
export function Hero({ label, value, sub, children }: { label: string; value: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="relative overflow-hidden rounded-[26px] bg-[linear-gradient(150deg,#1d4aa8,#13306e)] p-5 text-white shadow-[0_18px_40px_-20px_rgba(19,48,110,.9)]">
      <span aria-hidden className="absolute -left-10 -top-12 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
      <span className="relative block text-[14px] font-bold text-white/80">{label}</span>
      <span className="tabular relative mt-1 block text-[40px] font-black leading-none tracking-tight" aria-live="polite">{value}</span>
      {sub && <span className="relative mt-2 block text-[13.5px] font-bold text-gold">{sub}</span>}
      {children && <div className="relative mt-4">{children}</div>}
    </div>
  );
}

/** שורת סכום בפירוט */
export function Row({ color, label, value, note, strong }: { color?: string; label: string; value: string; note?: string; strong?: boolean }) {
  return (
    <div className={`flex items-center justify-between gap-3 py-2.5 ${strong ? "" : "border-b border-line last:border-0"}`}>
      <span className="flex items-center gap-2">
        {color && <span className="h-3 w-3 shrink-0 rounded-[4px]" style={{ background: color }} aria-hidden />}
        <span>
          <span className={`block text-[14.5px] ${strong ? "font-black text-navy" : "font-bold text-ink"}`}>{label}</span>
          {note && <span className="block text-[11.5px] text-muted">{note}</span>}
        </span>
      </span>
      <span dir="ltr" className={`tabular shrink-0 whitespace-nowrap text-[15.5px] ${strong ? "font-black text-royal" : "font-black text-navy"}`}>{value}</span>
    </div>
  );
}
