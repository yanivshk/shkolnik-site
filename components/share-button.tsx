"use client";

import { useEffect, useState } from "react";

/** כפתור שיתוף: משתף את הקישור לדף הנוכחי (חלון השיתוף של הטלפון), ובמחשב מעתיק אותו */
export function ShareButton({ className = "h-9 w-9" }: { className?: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2200);
    return () => clearTimeout(t);
  }, [copied]);

  const share = async () => {
    const url = location.href.split("#")[0];
    const title = document.title;
    if (navigator.share) {
      try { await navigator.share({ title, url }); return; } catch (e) { if ((e as Error).name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(url); setCopied(true); } catch { window.prompt("העתיקו את הקישור:", url); }
  };

  return (
    <span className="relative inline-flex">
      <button type="button" onClick={share} aria-label="שיתוף הקישור לדף" className={`grid place-items-center rounded-xl border border-line bg-white/70 text-royal ${className}`}>
        {/* חץ יוצא מקופסה (כמו באייפון), גדול ב-15% מאייקון התפריט */}
        <svg viewBox="0 0 24 24" className="h-[23px] w-[23px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M12 3v12M8 7l4-4 4 4" /><path d="M8 10H6a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1h-2" />
        </svg>
      </button>
      {copied && (
        <span role="status" className="absolute left-1/2 top-full z-[80] mt-2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-navy px-2.5 py-1 text-[12px] font-bold text-white shadow-lg">
          הקישור הועתק
        </span>
      )}
    </span>
  );
}
