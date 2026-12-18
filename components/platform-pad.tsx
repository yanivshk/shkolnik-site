"use client";

import { useRef, useState } from "react";

/**
 * שליטה למשחקי פלטפורמה בטלפון: כפתור קפיצה משמאל (יד שמאל) וג'ויסטיק מימין (יד ימין — תנועה וטיפוס), שתי אצבעות בבת אחת.
 * כלל האתר: בכל משחק שדורש שתי ידיים — התנועה ביד ימין והכפתור בצד שמאל.
 * הג'ויסטיק עובד ממקום הנגיעה: גרירה של ~14 פיקסלים לכל כיוון מספיקה.
 */
export function PlatformPad({ onStick, onJump, onTouch, active }: { onStick: (x: number, y: number) => void; onJump: () => void; onTouch: () => void; active: boolean }) {
  const stick = useRef<{ id: number; x: number; y: number } | null>(null);
  const knob = useRef<HTMLSpanElement>(null);
  const [dir, setDir] = useState({ x: 0, y: 0 });
  const [jumping, setJumping] = useState(false);
  const DEAD = 14;

  const setKnob = (dx: number, dy: number) => {
    const k = knob.current; if (!k) return;
    const m = Math.hypot(dx, dy), lim = 34, s = m > lim ? lim / m : 1;
    k.style.transform = `translate(${dx * s}px, ${dy * s}px)`;
  };
  const apply = (dx: number, dy: number) => {
    const x = dx > DEAD ? 1 : dx < -DEAD ? -1 : 0;
    // אנכי מנצח רק כשהוא ברור (טיפוס), כדי שהליכה באלכסון קל לא "תתפוס" סולם
    const y = Math.abs(dy) > DEAD && Math.abs(dy) > Math.abs(dx) * 0.6 ? Math.sign(dy) : 0;
    if (x !== dir.x || y !== dir.y) setDir({ x, y });
    onStick(x, y);
  };
  const down = (e: React.PointerEvent) => {
    e.preventDefault(); onTouch();
    if (stick.current) return;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    stick.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };
  const move = (e: React.PointerEvent) => {
    const s = stick.current; if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    // נקודת המוצא "נגררת" אחרי האצבע כשמתרחקים מאוד — כך שינוי כיוון מהיר
    const m = Math.hypot(dx, dy);
    if (m > 46) { s.x = e.clientX - (dx / m) * 46; s.y = e.clientY - (dy / m) * 46; }
    setKnob(e.clientX - s.x, e.clientY - s.y);
    apply(e.clientX - s.x, e.clientY - s.y);
  };
  const up = (e: React.PointerEvent) => {
    if (stick.current?.id !== e.pointerId) return;
    stick.current = null; setKnob(0, 0); setDir({ x: 0, y: 0 }); onStick(0, 0);
  };
  const jump = (e: React.PointerEvent) => { e.preventDefault(); onTouch(); setJumping(true); onJump(); };
  const arrow = (d: string, on: boolean) => <svg viewBox="0 0 24 24" className={`h-5 w-5 transition-colors ${on ? "text-gold" : "text-royal/45"}`} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;

  return (
    <div className={`flex w-full max-w-[460px] items-center justify-between gap-3 px-1 ${active ? "" : "opacity-90"}`} dir="ltr">
      <button
        type="button"
        aria-label="קפיצה"
        onPointerDown={jump}
        onPointerUp={() => setJumping(false)} onPointerCancel={() => setJumping(false)} onPointerLeave={() => setJumping(false)}
        className={`grid h-[96px] w-[96px] touch-none select-none place-items-center rounded-full bg-gradient-to-b from-[#ffe27a] to-[#f0be16] text-navy shadow-[0_5px_0_#b98c00,0_14px_26px_-12px_rgba(11,26,63,.7)] transition-transform duration-75 ${jumping ? "translate-y-[3px] shadow-[0_2px_0_#b98c00]" : ""}`}
      >
        <span className="flex flex-col items-center leading-none">
          <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 19V6M6 11l6-6 6 6" /></svg>
          <span className="mt-0.5 text-[14px] font-black">קפיצה</span>
        </span>
      </button>
      <div
        role="group"
        aria-label="ג'ויסטיק — גררו לכיוון ההליכה; למעלה ולמטה לטיפוס בסולם ובחבל"
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        className="relative grid h-[124px] w-[170px] touch-none select-none place-items-center rounded-[28px] bg-gradient-to-b from-white to-[#eef3fd] shadow-[inset_0_0_0_1px_rgba(29,74,168,.14),0_10px_24px_-14px_rgba(19,48,110,.55)]"
      >
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2">{arrow("M15 6l-6 6 6 6", dir.x < 0)}</span>
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2">{arrow("M9 6l6 6-6 6", dir.x > 0)}</span>
        <span className="pointer-events-none absolute left-1/2 top-2 -translate-x-1/2">{arrow("M6 15l6-6 6 6", dir.y < 0)}</span>
        <span className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2">{arrow("M6 9l6 6 6-6", dir.y > 0)}</span>
        <span className="pointer-events-none grid h-[58px] w-[58px] place-items-center rounded-full bg-royal/[0.07] shadow-[inset_0_0_0_1px_rgba(29,74,168,.12)]">
          <span ref={knob} className="h-[34px] w-[34px] rounded-full bg-gradient-to-b from-[#ffe27a] to-[#e8b400] shadow-[0_3px_0_#b98c00,0_6px_14px_-6px_rgba(11,26,63,.6)] transition-transform duration-75" />
        </span>
      </div>
    </div>
  );
}
