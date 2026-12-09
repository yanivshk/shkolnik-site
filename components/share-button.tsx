"use client";

import { useEffect, useState } from "react";
import { MENU } from "@/components/site-menu";
import { shareTitle } from "@/lib/share";

/** כפתור שיתוף: משתף את הקישור לדף הנוכחי עם הטקסט "יניב שקולניק | שם הדף" (חלון השיתוף של הטלפון), ובמחשב מעתיק אותם */
export function ShareButton({ className = "h-9 w-9", look }: { className?: string; /** מראה מלא במקום ברירת המחדל (למשל בתפריט) */ look?: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2200);
    return () => clearTimeout(t);
  }, [copied]);

  const share = async () => {
    const url = location.href.split("#")[0];
    // "יניב שקולניק | שם הדף" — שם הדף כמו בתפריט, ואם אינו בתפריט: מכותרת הלשונית
    const page = location.pathname === "/" ? null : MENU.find((m) => m.href === location.pathname)?.label ?? document.title.split(" | ")[0];
    const text = shareTitle(page);
    if (navigator.share) {
      try { await navigator.share({ title: text, text, url }); return; } catch (e) { if ((e as Error).name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(`${text}\n${url}`); setCopied(true); } catch { window.prompt(text, url); }
  };

  return (
    <span className="relative inline-flex">
      <button type="button" onClick={share} aria-label="שיתוף הקישור לדף" className={`grid place-items-center ${look ?? "rounded-xl border border-line bg-white/70 text-royal"} ${className}`}>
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
