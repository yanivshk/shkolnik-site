"use client";

import { useEffect, useState } from "react";

/** כרטיס "היום": תאריך עברי ולועזי (מהדפדפן, שעון ישראל) + כפתור ללוח השנה המלא של 2net */
export function HebrewToday({ source }: { source: string }) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => { setNow(new Date()); const id = setInterval(() => setNow(new Date()), 60_000); return () => clearInterval(id); }, []);
  const tz = { timeZone: "Asia/Jerusalem" } as const;
  const heb = now ? new Intl.DateTimeFormat("he-u-ca-hebrew", { ...tz, day: "numeric", month: "long", year: "numeric" }).format(now) : "";
  const weekday = now ? new Intl.DateTimeFormat("he-IL", { ...tz, weekday: "long" }).format(now) : "";
  const greg = now ? new Intl.DateTimeFormat("he-IL", { ...tz, day: "numeric", month: "long", year: "numeric" }).format(now) : "";
  return (
    <div>
      <section className="relative isolate overflow-hidden rounded-[var(--radius-card)] bg-gradient-to-br from-navy via-royal to-royal-2 p-5 text-white shadow-[0_18px_40px_-20px_rgba(19,48,110,0.8)]">
        <div className="maccabi-stripes absolute inset-0 -z-10 opacity-50" />
        <p className="text-[13px] font-semibold text-white/75">היום · {weekday}</p>
        <p className="mt-1 text-[30px] font-black leading-tight">{heb || "…"}</p>
        <p className="mt-1 text-[15px] font-semibold text-gold">{greg}</p>
      </section>

      <a
        href={source}
        target="_blank"
        rel="noopener noreferrer"
        className="press group mt-4 flex items-center justify-between gap-3 rounded-[var(--radius-card)] bg-gradient-to-l from-gold to-[#ffe27a] px-5 py-4 text-navy shadow-[0_12px_26px_-14px_rgba(185,140,0,0.9)] ring-1 ring-gold-deep/30"
      >
        <span className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-white/60">
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 6h16v14H4zM4 10h16M9 3v4M15 3v4" /></svg>
          </span>
          <span>
            <span className="block text-[17px] font-black">פתיחת לוח השנה המלא</span>
            <span className="block text-[12.5px] font-semibold text-navy/75">חגים, זמני שבת ופרשה · 2net · נפתח בלשונית חדשה</span>
          </span>
        </span>
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-navy text-gold transition-transform group-hover:-translate-x-1">
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
        </span>
      </a>

      <p className="mt-3 rounded-xl bg-gold-soft/60 px-3 py-2 text-[12px] leading-relaxed text-ink/80">
        לוח השנה של 2net כבר לא ניתן להצגה בתוך אתרים אחרים (האתר חוסם הטמעה), ולכן הוא נפתח באתר שלהם. התאריך העברי כאן מחושב בדפדפן שלכם לפי שעון ישראל.
      </p>
    </div>
  );
}
