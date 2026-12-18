"use client";

import { menuCovering } from "@/lib/menu-cover";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { NewRecordForm, RecordHud, beatsRecord, useSiteRecord } from "@/components/game-record";
import { ShooterPad } from "@/components/space-invasion";
import { SoundIcon } from "@/components/sound-icon";
import { RaceSound } from "@/components/race-audio";
import { PlatformPad } from "@/components/platform-pad";
import type { GameId } from "@/lib/game-records-core";

/**
 * מסגרת משותפת למשחקי המירוץ: לוח תוצאות, קנבס, מסכי פתיחה/הפסקה/סיום, שיא האתר, שמירה והמשך,
 * השתקה ביציאה, לולאת משחק בקצב קבוע ושליטה בחצי התחתון של המסך.
 */
export type RaceAdapter<G> = {
  id: GameId; title: string; intro: string; W: number; H: number;
  newGame: () => G;
  step: (g: G, dt: number) => string[];
  render: (ctx: CanvasRenderingContext2D, g: G, now: number) => void;
  serialize: (g: G) => string; deserialize: (s: string | null) => G | null;
  isOver: (g: G) => boolean;
  hud: (g: G) => { score: number; level: string; levelLabel: string; lives?: number };
  sound: (s: RaceSound, e: string, g: G) => void;
  engine: (g: G) => { k: number; on: boolean; boost?: boolean };
  padDown: (g: G) => void; padMove: (g: G, dx: number) => void; padUp: (g: G, tapped: boolean) => void;
  /** גרירה אנכית מנקודת המגע (חיובי = למטה) */ padMoveY?: (g: G, dy: number) => void;
  keyDown: (g: G, key: string) => boolean; keyUp: (g: G, key: string) => void;
  padLabel: string;
  lifeIcon?: ReactNode;
  /** "platform" — ג'ויסטיק + כפתור קפיצה (שתי אצבעות) במקום משטח הגרירה */
  controls?: "pad" | "platform";
  stick?: (g: G, x: number, y: number) => void;
  jump?: (g: G) => void;
};

type Phase = "intro" | "running" | "paused" | "over";

export function RaceFrame<G>({ a }: { a: RaceAdapter<G> }) {
  const site = useSiteRecord(a.id);
  const played = useRef(0);
  const [recordOpen, setRecordOpen] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const game = useRef<G>(a.newGame());
  const sound = useRef<RaceSound | null>(null);
  const [phase, setPhase] = useState<Phase>("intro");
  const phaseRef = useRef<Phase>("intro");
  const [hud, setHud] = useState({ score: 0, hi: 0, level: "1", lives: 3 });
  const [muted, setMuted] = useState(false);
  const [resumed, setResumed] = useState(false);
  const setP = (p: Phase) => { phaseRef.current = p; setPhase(p); };
  const HI = `${a.id}-hi`, SAVE = `${a.id}-save`, MUTE = `${a.id}-mute`;

  useEffect(() => {
    sound.current = new RaceSound();
    try {
      const hi = Number(localStorage.getItem(HI)) || 0;
      setHud((h) => ({ ...h, hi }));
      setMuted(localStorage.getItem(MUTE) === "1");
      const saved = a.deserialize(localStorage.getItem(SAVE));
      if (saved) { played.current = Number(localStorage.getItem(SAVE + "-t")) || 0; game.current = saved; const h = a.hud(saved); setHud({ score: h.score, hi: Math.max(hi, h.score), level: h.level, lives: h.lives ?? 0 }); setResumed(true); setP("paused"); }
    } catch { /* ignore */ }
  }, [a, HI, MUTE, SAVE]);
  useEffect(() => { if (sound.current) sound.current.muted = muted; try { localStorage.setItem(MUTE, muted ? "1" : "0"); } catch { /* ignore */ } }, [muted, MUTE]);

  const save = useCallback(() => {
    try {
      const g = game.current;
      if ((phaseRef.current === "running" || phaseRef.current === "paused") && !a.isOver(g)) { localStorage.setItem(SAVE, a.serialize(g)); localStorage.setItem(SAVE + "-t", String(Math.round(played.current))); }
      else localStorage.removeItem(SAVE);
    } catch { /* ignore */ }
  }, [a, SAVE]);

  const start = useCallback(() => {
    sound.current?.unlock();
    if (phaseRef.current === "over" || phaseRef.current === "intro") { game.current = a.newGame(); played.current = 0; sound.current?.start(); try { localStorage.removeItem(SAVE); localStorage.removeItem(SAVE + "-t"); } catch { /* ignore */ } }
    setResumed(false); setP("running");
  }, [a, SAVE]);
  const resume = useCallback(() => { sound.current?.unlock(); setResumed(false); setP("running"); }, []);
  const togglePause = useCallback(() => { if (phaseRef.current === "running") setP("paused"); else if (phaseRef.current === "paused") resume(); }, [resume]);
  const newRound = useCallback(() => { setP("intro"); start(); }, [start]);

  // מגע: נגיעה קצרה בלי גרירה = "הקשה" (למשל ניטרו)
  const touch = useRef({ t: 0, moved: 0 });
  const padDown = useCallback(() => {
    if (phaseRef.current === "intro" || phaseRef.current === "over") start();
    else if (phaseRef.current === "paused") resume();
    touch.current = { t: performance.now(), moved: 0 };
    a.padDown(game.current);
  }, [a, start, resume]);
  const padMove = useCallback((dx: number) => { touch.current.moved += Math.abs(dx); if (phaseRef.current === "running") a.padMove(game.current, dx); }, [a]);
  const padMoveY = useCallback((dy: number) => { if (Math.abs(dy) > 6) touch.current.moved += 8; if (phaseRef.current === "running") a.padMoveY?.(game.current, dy); }, [a]);
  const padUp = useCallback(() => { const tapped = performance.now() - touch.current.t < 220 && touch.current.moved < 8; a.padUp(game.current, tapped && phaseRef.current === "running"); }, [a]);

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    let raf = 0, last = performance.now(), acc = 0, lastHud = "";
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      if (menuCovering() && phaseRef.current !== "running") { raf = requestAnimationFrame(loop); return; } // התפריט מכסה — לא מציירים
      const g = game.current;
      if (phaseRef.current === "running") {
        acc += dt; played.current += dt;
        while (acc >= 1 / 120) {
          acc -= 1 / 120;
          for (const e of a.step(g, 1 / 120)) if (sound.current) a.sound(sound.current, e, g);
          if (a.isOver(g)) { setP("over"); setRecordOpen(true); try { localStorage.removeItem(SAVE); } catch { /* ignore */ } break; }
        }
        const en = a.engine(g); sound.current?.engine(en.k, en.on, en.boost);
      } else sound.current?.engine(0, false);
      const cv = canvas.current; if (!cv) return; // העמוד כבר נסגר
      ctx.setTransform(cv.width / a.W, 0, 0, cv.height / a.H, 0, 0);
      a.render(ctx, g, now / 1000);
      const h = a.hud(g), key = `${h.score}|${h.level}|${h.lives}`;
      if (key !== lastHud) {
        lastHud = key;
        setHud((o) => {
          const hi = Math.max(o.hi, h.score);
          if (hi > o.hi) try { localStorage.setItem(HI, String(hi)); } catch { /* ignore */ }
          return { score: h.score, hi, level: h.level, lives: h.lives ?? 0 };
        });
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const vis = () => { if (!document.hidden) return; if (phaseRef.current === "running") setP("paused"); a.padUp(game.current, false); sound.current?.silence(); save(); };
    const hide = () => { sound.current?.silence(); save(); };
    document.addEventListener("visibilitychange", vis);
    window.addEventListener("pagehide", hide);
    return () => { cancelAnimationFrame(raf); document.removeEventListener("visibilitychange", vis); window.removeEventListener("pagehide", hide); hide(); };
  }, [a, save, HI, SAVE]);

  useEffect(() => {
    const typing = (e: KeyboardEvent) => !!(e.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable]");
    const down = (e: KeyboardEvent) => {
      if (typing(e)) return;
      if (e.key === "p" || e.key === "P" || e.key === "פ") { togglePause(); return; }
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " "].includes(e.key)) {
        e.preventDefault();
        if (phaseRef.current !== "running") { if (phaseRef.current === "paused") resume(); else start(); }
      }
      a.keyDown(game.current, e.key);
    };
    const up = (e: KeyboardEvent) => { if (!typing(e)) a.keyUp(game.current, e.key); };
    window.addEventListener("keydown", down); window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, [a, start, resume, togglePause]);

  return (
    <div className="select-none">
      <div className="mb-2 flex items-center justify-between gap-1.5 rounded-2xl border border-royal/10 bg-white px-3 py-1.5" dir="rtl">
        <span className="flex items-baseline gap-1"><span className="text-[11.5px] font-bold text-muted">ניקוד</span><span className="tabular text-[17px] font-black text-navy">{hud.score.toLocaleString("he-IL")}</span></span>
        <span className="min-w-0"><RecordHud enabled={site.enabled} record={site.record} personal={hud.hi} /></span>
        <span className="flex items-baseline gap-1"><span className="text-[11.5px] font-bold text-muted">{a.hud(game.current).levelLabel}</span><span className="tabular text-[17px] font-black text-navy">{hud.level}</span></span>
        {a.lifeIcon && <span className="flex items-center gap-0.5" aria-label={`חיים: ${hud.lives}`}>{Array.from({ length: Math.max(0, Math.min(3, hud.lives)) }, (_, i) => <span key={i}>{a.lifeIcon}</span>)}</span>}
        <span className="flex items-center gap-1">
          <button type="button" onClick={() => { sound.current?.unlock(); setMuted((m) => !m); }} aria-label={muted ? "הפעלת צליל" : "השתקה"} className="grid h-8 w-8 place-items-center rounded-xl bg-royal/[0.06] text-royal"><SoundIcon muted={muted} /></button>
          <button type="button" onClick={togglePause} disabled={phase === "intro" || phase === "over"} aria-label={phase === "paused" ? "המשך" : "הפסקה"} className="grid h-8 w-8 place-items-center rounded-xl bg-royal/[0.06] text-[12px] font-black text-royal disabled:opacity-40">{phase === "paused" ? "▶" : "❚❚"}</button>
        </span>
      </div>

      <div className="relative mx-auto overflow-hidden rounded-[22px] shadow-[0_20px_44px_-22px_rgba(11,26,63,.9)] ring-1 ring-royal/20" style={{ maxWidth: `min(460px, calc((100svh - 350px) * ${a.W / a.H}))` }}>
        <canvas ref={canvas} width={a.W * 2} height={a.H * 2} className="block w-full touch-none bg-[#0b1a3f]" style={{ aspectRatio: `${a.W} / ${a.H}` }} aria-label="מסך המשחק" />
        {phase === "over" && recordOpen && beatsRecord(site.enabled, site.record, hud.score) && (
          <NewRecordForm game={a.id} score={hud.score} seconds={played.current} previous={site.record} onDone={(r) => { if (r) site.setRecord(r); setRecordOpen(false); }} />
        )}
        {phase !== "running" && (resumed ? (
          <div className="absolute inset-0 grid place-items-center bg-[#0b1a3f]/75 text-center text-white backdrop-blur-[2px]">
            <span>
              <span className="block text-[30px] font-black text-gold">המשחק נשמר</span>
              <span className="mt-1 block text-[15px] font-bold text-white/85">ניקוד {hud.score.toLocaleString("he-IL")} · {a.hud(game.current).levelLabel} {hud.level}</span>
              <button type="button" onClick={resume} className="mx-auto mt-4 flex items-center gap-2 rounded-full bg-gold px-5 py-2.5 text-[17px] font-black text-navy shadow-[0_4px_0_#b98c00]">▶ המשך משחק</button>
              <button type="button" onClick={newRound} className="mx-auto mt-3 block rounded-full px-4 py-1.5 text-[14px] font-bold text-white/85 underline underline-offset-4">משחק חדש</button>
            </span>
          </div>
        ) : (
          <button type="button" onClick={phase === "paused" ? resume : start} className="absolute inset-0 grid place-items-center bg-[#0b1a3f]/60 text-center text-white backdrop-blur-[2px]">
            <span>
              <span className="block text-[30px] font-black text-gold">{phase === "over" ? "המשחק נגמר" : phase === "paused" ? "הפסקה" : a.title}</span>
              {phase === "over" && <span className="mt-1 block text-[16px] font-bold">ניקוד: {hud.score.toLocaleString("he-IL")}</span>}
              {phase === "over" && site.record && <span className="mt-1 block text-[13px] font-bold text-white/80">🏆 שיא האתר: {site.record.score.toLocaleString("he-IL")} · {site.record.name}</span>}
              <span className="mx-auto mt-4 inline-flex items-center gap-2 rounded-full bg-gold px-5 py-2.5 text-[17px] font-black text-navy shadow-[0_4px_0_#b98c00]">▶ {phase === "paused" ? "המשך" : phase === "over" ? "משחק חדש" : "התחלה"}</span>
              {phase === "intro" && <span className="mt-4 block px-6 text-[13px] leading-relaxed text-white/85">{a.intro}</span>}
            </span>
          </button>
        ))}
      </div>

      <div className="mt-2.5 flex justify-center">
        {a.controls === "platform" ? (
          <PlatformPad
            active={phase === "running"}
            onTouch={() => { if (phaseRef.current === "intro" || phaseRef.current === "over") start(); else if (phaseRef.current === "paused") resume(); }}
            onStick={(x, y) => a.stick?.(game.current, x, y)}
            onJump={() => { if (phaseRef.current === "running") a.jump?.(game.current); }}
          />
        ) : (
          <ShooterPad onDown={padDown} onMove={padMove} onMoveY={a.padMoveY ? padMoveY : undefined} onUp={padUp} active={phase === "running"} label={a.padLabel} />
        )}
      </div>
    </div>
  );
}
