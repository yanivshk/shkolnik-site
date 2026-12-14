"use client";

import { useEffect } from "react";

/**
 * כניסה חלקה של סקשנים (".reveal") בפעם הראשונה שהם נכנסים למסך — ופעם אחת בלבד.
 * אחרי הכניסה הקלאסים מוסרים, כך שהדפדפן משחרר את השכבה של הסקשן מהזיכרון
 * (אנימציה צמודת-גלילה החזיקה כל סקשן כשכבה ענקית לאורך כל זמן השהייה בעמוד).
 */
export function RevealObserver() {
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    const els = Array.from(document.querySelectorAll<HTMLElement>(".reveal")).filter((el) => el.getBoundingClientRect().top > innerHeight * 0.9);
    if (!els.length) return;
    for (const el of els) el.classList.add("reveal-pending");
    const io = new IntersectionObserver((entries) => {
      for (const en of entries) {
        if (!en.isIntersecting) continue;
        const el = en.target as HTMLElement;
        io.unobserve(el);
        el.classList.add("reveal-in");
        const done = () => { el.classList.remove("reveal-pending", "reveal-in"); };
        el.addEventListener("transitionend", done, { once: true });
        setTimeout(done, 900);
      }
    }, { rootMargin: "0px 0px -12% 0px" });
    for (const el of els) io.observe(el);
    return () => io.disconnect();
  }, []);
  return null;
}
