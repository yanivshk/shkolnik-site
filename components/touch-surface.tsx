"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

/**
 * משטח מגע שקוף שמכסה את כל החצי התחתון של המסך בזמן משחק.
 * כל מגע בו הולך רק למשחק: בלי גלילה, בלי זום, בלי "משיכה לרענון", בלי תפריט לחיצה ארוכה ובלי סימון טקסט.
 * פעיל רק כשהמשחק רץ — בהפסקה/פתיחה/סיום הכפתורים שמתחת זמינים כרגיל.
 */
export function TouchSurface({ active, onDown, onMove, onUp, label }: {
  active: boolean;
  onDown: (e: React.PointerEvent) => void;
  onMove: (e: React.PointerEvent) => void;
  onUp: (e: React.PointerEvent) => void;
  label: string;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!active) return;
    const html = document.documentElement;
    html.classList.add("game-touch");
    return () => html.classList.remove("game-touch");
  }, [active]);
  if (!mounted || !active) return null;
  return createPortal(
    <div
      role="application"
      aria-label={label}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onContextMenu={(e) => e.preventDefault()}
      className="game-surface fixed inset-x-0 bottom-0 z-[70] h-[50svh] touch-none select-none"
    />,
    document.body,
  );
}
