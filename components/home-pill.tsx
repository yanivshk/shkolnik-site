"use client";

import { useEffect, useRef, useState } from "react";
import type React from "react";

/**
 * "אי ניווט": כמוסה קבועה במרכז העליון — בית + "למסך הבית".
 * מופיעה בכל אריח ובתפריט הראשי (גם כשגוללים). בגלילה למטה מתכווצת לעיגול הבית בלבד,
 * ובגלילה למעלה / בראש הדף נפתחת שוב. לא חוסמת דבר מלבד עצמה.
 */
export function HomePill({ scrollerRef, menuOpen, onHome }: { scrollerRef: React.RefObject<HTMLElement | null>; menuOpen: boolean; onHome: () => void }) {
  const [small, setSmall] = useState(false);
  const last = useRef({ y: 0, el: null as EventTarget | null });
  useEffect(() => {
    const scroller = menuOpen ? scrollerRef.current : null;
    let raf = 0;
    const read = (t: EventTarget | null) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const y = t instanceof HTMLElement ? t.scrollTop : window.scrollY;
        const l = last.current;
        if (l.el !== t) { l.el = t; l.y = y; }
        const d = y - l.y;
        if (y < 60) setSmall(false);
        else if (d > 8) setSmall(true);
        else if (d < -14) setSmall(false);
        if (Math.abs(d) > 8 || y < 60) l.y = y;
      });
    };
    const onWin = () => read(window);
    const onSc = () => read(scroller);
    window.addEventListener("scroll", onWin, { passive: true });
    scroller?.addEventListener("scroll", onSc, { passive: true });
    // החלפת הקשר (פתיחת/סגירת התפריט) — מתחילים פתוח
    setSmall(scroller ? scroller.scrollTop > 60 : window.scrollY > 60);
    last.current = { y: scroller ? scroller.scrollTop : window.scrollY, el: scroller ?? window };
    return () => { cancelAnimationFrame(raf); window.removeEventListener("scroll", onWin); scroller?.removeEventListener("scroll", onSc); };
  }, [menuOpen, scrollerRef]);

  return (
    <button type="button" onClick={onHome} aria-label="למסך הבית" className={`home-pill${small ? " is-small" : ""}`}>
      <span className="home-pill-ic" aria-hidden>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round"><path d="M3.5 11 12 4l8.5 7" /><path d="M6 9.5V19a1 1 0 0 0 1 1h3.5v-5h3v5H17a1 1 0 0 0 1-1V9.5" /></svg>
      </span>
      <span className="home-pill-t">למסך הבית</span>
    </button>
  );
}
