"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

/**
 * חיצי "אחורה" ו"קדימה" כמו בדפדפן, בשורה העליונה של כל עמוד.
 * האתר שומר רשימת עמודים שביקרו בהם בכרטיסייה הזאת (sessionStorage), כדי לדעת מתי יש לאן לחזור:
 * חץ אחורה דלוק רק כשיש עמוד קודם, וחץ קדימה דלוק רק אחרי שחזרו אחורה. אחרת — כבויים.
 */
type Stack = { list: string[]; i: number; pending?: "back" | "fwd" };
const KEY = "site-nav-stack";
const read = (): Stack => { try { const s = JSON.parse(sessionStorage.getItem(KEY) ?? "null"); if (s && Array.isArray(s.list) && Number.isInteger(s.i)) return s; } catch { /* ignore */ } return { list: [], i: -1 }; };
const write = (s: Stack) => { try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ } };

/** מעדכן את הרשימה לפי העמוד הנוכחי — גם אחרי מעבר רגיל, וגם אחרי חזרה בדפדפן */
export function trackVisit(path: string, s: Stack = read()): Stack {
  const next: Stack = { list: [...s.list], i: s.i };
  if (s.pending === "back" && s.list[s.i - 1] === path) next.i = s.i - 1;
  else if (s.pending === "fwd" && s.list[s.i + 1] === path) next.i = s.i + 1;
  else if (s.list[s.i] === path) { /* רענון או אותו עמוד */ }
  else if (s.list[s.i - 1] === path) next.i = s.i - 1; // חזרה בדפדפן
  else if (s.list[s.i + 1] === path) next.i = s.i + 1; // קדימה בדפדפן
  else { next.list = [...s.list.slice(0, s.i + 1), path].slice(-50); next.i = next.list.length - 1; }
  return next;
}

const back = <path d="M9 6l6 6-6 6" />, fwd = <path d="M15 6l-6 6 6 6" />;

export function NavArrows({ size = 36 }: { size?: number }) {
  const path = usePathname() || "/";
  const router = useRouter();
  const [st, setSt] = useState<Stack>({ list: [], i: -1 });
  useEffect(() => { const s = trackVisit(path); write(s); setSt(s); }, [path]);
  const canBack = st.i > 0, canFwd = st.i >= 0 && st.i < st.list.length - 1;
  const go = (dir: "back" | "fwd") => {
    const s = read(), target = s.list[dir === "back" ? s.i - 1 : s.i + 1];
    if (!target) return;
    write({ ...s, pending: dir });
    router.push(target);
  };
  const btn = (on: boolean) =>
    `grid place-items-center rounded-xl border transition-[transform,opacity] active:scale-95 ${on ? "border-royal/20 bg-white/75 text-royal shadow-[0_4px_12px_-8px_rgba(19,48,110,.5)]" : "border-royal/10 bg-white/55 text-royal/30"}`;
  const icon = (d: React.ReactNode) => <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{d}</svg>;
  return (
    <span className="flex items-center gap-1.5" dir="rtl">
      <button type="button" onClick={() => go("back")} disabled={!canBack} aria-label="אחורה" title="אחורה" className={btn(canBack)} style={{ width: size, height: size }}>{icon(back)}</button>
      <button type="button" onClick={() => go("fwd")} disabled={!canFwd} aria-label="קדימה" title="קדימה" className={btn(canFwd)} style={{ width: size, height: size }}>{icon(fwd)}</button>
    </span>
  );
}
