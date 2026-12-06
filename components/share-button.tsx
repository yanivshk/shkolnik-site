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
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <circle cx="18" cy="5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="19" r="2.5" /><path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4" />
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
