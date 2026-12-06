"use client";

import { useEffect, useState } from "react";
import { RadarTab } from "./radar";
import { ForecastTab } from "./forecast";
import { StationsTab } from "./stations";

/** "גשם גשם מטפטף": מכ״ם + תחזית קצרת טווח, תחזית מודלים לפי יישוב, ותחנות מדידה. הלשונית נשמרת בכתובת (?tab=) */

type Tab = "radar" | "forecast" | "stations";
const TABS: { key: Tab; label: string; sub: string; icon: string }[] = [
  { key: "radar", label: "מכ״ם", sub: "שעה קדימה", icon: "M12 12 19 5M12 3a9 9 0 1 0 9 9M12 7a5 5 0 1 0 5 5M12 11a1 1 0 1 0 1 1" },
  { key: "forecast", label: "תחזית", sub: "5 מודלים", icon: "M4 19h16M7 16V9M12 16V5M17 16v-4" },
  { key: "stations", label: "תחנות", sub: "גשם שנמדד", icon: "M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10zM12 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4z" },
];

export function RainPage() {
  const [tab, setTab] = useState<Tab>("radar");
  const [seen, setSeen] = useState<Set<Tab>>(new Set(["radar"]));
  useEffect(() => {
    const t = new URLSearchParams(location.search).get("tab") as Tab | null;
    if (t && TABS.some((x) => x.key === t)) { setTab(t); setSeen((s) => new Set(s).add(t)); }
  }, []);
  const go = (t: Tab) => {
    setTab(t);
    setSeen((s) => new Set(s).add(t));
    try { history.replaceState(null, "", t === "radar" ? location.pathname : `?tab=${t}`); } catch { /* ignore */ }
  };

  return (
    <div>
      <div role="tablist" aria-label="תצוגה" className="sticky z-30 mb-3 grid grid-cols-3 gap-1.5 rounded-2xl border border-royal/10 bg-white/90 p-1.5 shadow-[0_12px_30px_-20px_rgba(19,48,110,.6)] backdrop-blur" style={{ top: "calc(8px + env(safe-area-inset-top, 0px))" }}>
        {TABS.map((t) => {
          const on = t.key === tab;
          return (
            <button key={t.key} role="tab" type="button" aria-selected={on} onClick={() => go(t.key)} className={`relative isolate flex items-center justify-center gap-1.5 overflow-hidden rounded-xl px-1.5 py-2 transition-all ${on ? "bg-gradient-to-br from-navy via-royal to-royal-2 text-white shadow-[0_8px_20px_-10px_rgba(19,48,110,.9)]" : "text-navy hover:bg-royal/[0.05]"}`}>
              <svg viewBox="0 0 24 24" className={`h-5 w-5 shrink-0 ${on ? "text-gold" : "text-royal"}`} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={t.icon} /></svg>
              <span className="text-right leading-tight">
                <span className="block text-[14.5px] font-extrabold">{t.label}</span>
                <span className={`block text-[10.5px] font-semibold ${on ? "text-white/75" : "text-muted"}`}>{t.sub}</span>
              </span>
            </button>
          );
        })}
      </div>

      {/* כל לשונית נבנית בפעם הראשונה שנפתחת, ונשארת (המפות לא נטענות מחדש) */}
      <div hidden={tab !== "radar"}>{seen.has("radar") && <RadarTab active={tab === "radar"} />}</div>
      <div hidden={tab !== "forecast"}>{seen.has("forecast") && <ForecastTab />}</div>
      <div hidden={tab !== "stations"}>{seen.has("stations") && <StationsTab active={tab === "stations"} />}</div>

      <p className="mb-6 mt-4 rounded-xl bg-gold-soft/60 px-3 py-2 text-[11.5px] leading-relaxed text-ink/80">
        התחזיות והנתונים בדף הם הערכה בלבד ואינם ודאיים — לשימוש פנאי. מקורות: השירות המטאורולוגי הישראלי (מכ״ם), השירות המטאורולוגי החקלאי של משרד החקלאות (תחנות) ו-Open-Meteo (מודלים). הגופים אינם אחראים למידע ואינם צד לפרסומו.
      </p>
    </div>
  );
}
