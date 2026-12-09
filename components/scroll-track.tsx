"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { usePathname } from "next/navigation";

/**
 * פס גלילה בצד ימין (כמו פס הגלילה של הדפדפן): גודל הפס יחסי לאורך הדף — קבוע בזמן הגלילה —
 * והוא זז מלמעלה למטה לפי מיקום הגלילה. בלי target: גלילת הדף; עם target: גלילה בתוך אלמנט (התפריט).
 * בעמוד הבית — אין פס שלנו, ופס הגלילה של הדפדפן נשאר גלוי. בשאר הדפים פס הדפדפן מוסתר (מחלקה hide-native-scroll על html).
 */
export function ScrollTrack(props: { target?: RefObject<HTMLElement | null>; z?: number }) {
  const path = usePathname();
  const home = !props.target && path === "/";
  useEffect(() => {
    if (props.target || home) return;
    const root = document.documentElement;
    root.classList.add("hide-native-scroll");
    return () => root.classList.remove("hide-native-scroll");
  }, [home, props.target]);
  return home ? null : <Track {...props} />;
}

function Track({ target, z = 60 }: { target?: RefObject<HTMLElement | null>; z?: number }) {
  const [s, setS] = useState<{ top: number; h: number } | null>(null);
  const [active, setActive] = useState(false);
  const idle = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const el = target?.current ?? null;
    const read = () => {
      const sh = el ? el.scrollHeight : document.documentElement.scrollHeight;
      const ch = el ? el.clientHeight : window.innerHeight;
      const st = el ? el.scrollTop : window.scrollY;
      const max = sh - ch;
      if (max < 40) { setS(null); return; }
      const track = ch * 0.8; // המסילה: 80% מגובה המסך
      const h = Math.max(36, (ch / sh) * track);
      setS({ h, top: (Math.min(1, st / max)) * (track - h) });
    };
    const onScroll = () => {
      read();
      setActive(true);
      if (idle.current) clearTimeout(idle.current);
      idle.current = setTimeout(() => setActive(false), 1200);
    };
    read();
    const src: HTMLElement | Window = el ?? window;
    src.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", read);
    // תוכן שנטען אחרי הפתיחה משנה את אורך הדף
    const ro = new ResizeObserver(read);
    ro.observe(el ?? document.body);
    return () => { src.removeEventListener("scroll", onScroll); window.removeEventListener("resize", read); ro.disconnect(); if (idle.current) clearTimeout(idle.current); };
  }, [target]);

  if (!s) return null;
  return (
    <span aria-hidden className="scroll-track" style={{ zIndex: z }}>
      <span className={`scroll-track-thumb ${active ? "is-active" : ""}`} style={{ height: s.h, transform: `translateY(${s.top}px)` }} />
    </span>
  );
}
