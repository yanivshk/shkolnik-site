"use client";

import { useCallback, useEffect, useState } from "react";
import { NAME_MAX, hebrewOnly, type GameId, type GameRecord } from "@/lib/game-records-core";

/** שיא האתר במשחק: נטען מהשרת; enabled=false כשהמאגר לא מחובר */
export function useSiteRecord(game: GameId) {
  const [state, setState] = useState<{ enabled: boolean; record: GameRecord | null; loaded: boolean }>({ enabled: false, record: null, loaded: false });
  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/records/${game}`, { cache: "no-store" });
      const j = await r.json();
      setState({ enabled: Boolean(j.enabled), record: j.record ?? null, loaded: true });
    } catch { setState((s) => ({ ...s, loaded: true })); }
  }, [game]);
  useEffect(() => { void load(); }, [load]);
  const setRecord = useCallback((record: GameRecord) => setState((s) => ({ ...s, record })), []);
  return { ...state, reload: load, setRecord };
}

/** האם ניקוד שובר את שיא האתר */
export const beatsRecord = (enabled: boolean, record: GameRecord | null, score: number) => enabled && score > 0 && (!record || score > record.score);

/** חלון "שברת את השיא!" — הזנת שם פרטי ושמירה בשרת */
export function NewRecordForm({ game, score, seconds, previous, onDone }: { game: GameId; score: number; seconds: number; previous: GameRecord | null; onDone: (r: GameRecord | null) => void }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { try { setName(hebrewOnly(localStorage.getItem("games-player-name") ?? "")); } catch { /* ignore */ } }, []);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      const r = await fetch(`/api/records/${game}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ score, name, seconds: Math.round(seconds) }) });
      const j = await r.json();
      if (j.ok) { try { localStorage.setItem("games-player-name", name.trim()); } catch { /* ignore */ } onDone(j.record); }
      else { setError(j.error || "השמירה נכשלה"); if (j.record && j.record.score >= score) setTimeout(() => onDone(j.record), 1800); }
    } catch { setError("אין חיבור — נסו שוב"); }
    setBusy(false);
  };
  return (
    <div className="absolute inset-0 z-20 grid place-items-center bg-[#0b1a3f]/85 p-5 text-center text-white backdrop-blur-[3px]" dir="rtl">
      <form onSubmit={submit} className="w-full max-w-[300px]">
        <span className="block text-[40px] leading-none">🏆</span>
        <span className="mt-2 block text-[24px] font-black text-gold">שברת את שיא האתר!</span>
        <span className="mt-1 block text-[15px] font-bold text-white/90">{score.toLocaleString("he-IL")} נקודות{previous ? ` · השיא הקודם ${previous.score.toLocaleString("he-IL")} של ${previous.name}` : ""}</span>
        <label className="mt-4 block text-[13px] font-bold text-white/80" htmlFor="record-name">השם הפרטי שלך בעברית (עד 10 אותיות) — יוצג לכל מי שנכנס למשחק</label>
        <input id="record-name" value={name} onChange={(e) => setName(hebrewOnly(e.target.value))} maxLength={NAME_MAX} lang="he" dir="rtl" autoFocus autoComplete="given-name" enterKeyHint="done"
          className="mt-2 w-full rounded-2xl border-0 bg-white px-4 py-3 text-center text-[18px] font-black text-navy outline-none ring-2 ring-gold/60 focus:ring-gold" placeholder="למשל: נועה" />
        {error && <span className="mt-2 block text-[13px] font-bold text-rose-300">{error}</span>}
        <button type="submit" disabled={busy || name.trim().length < 2} className="mt-4 w-full rounded-full bg-gold px-5 py-3 text-[17px] font-black text-navy shadow-[0_4px_0_#b98c00] disabled:opacity-50">{busy ? "שומר…" : "שמירת השיא"}</button>
        <button type="button" onClick={() => onDone(null)} className="mt-2 block w-full py-1.5 text-[13px] font-bold text-white/70 underline underline-offset-4">דילוג</button>
      </form>
    </div>
  );
}

/**
 * שיא האתר בשורת הניקוד — תמיד גלוי: גביע, הניקוד, ומתחתיו מי שבר אותו.
 * כשהמאגר לא מחובר — מציג את השיא האישי במכשיר, כמו קודם.
 */
export function RecordHud({ enabled, record, personal }: { enabled: boolean; record: GameRecord | null; personal: number }) {
  if (!enabled) {
    return <span className="flex items-baseline gap-1"><span className="text-[11.5px] font-bold text-muted">שיא</span><span className="tabular text-[17px] font-black text-navy">{personal}</span></span>;
  }
  return (
    <span className="flex min-w-0 items-center gap-1" aria-label={record ? `שיא האתר: ${record.score} נקודות, ${record.name}` : "שיא האתר: עדיין אין"}>
      <span className="text-[17px] leading-none" aria-hidden>🏆</span>
      <span className="flex min-w-0 flex-col leading-[1.05]">
        <span className="tabular text-[15px] font-black text-navy">{record ? record.score.toLocaleString("he-IL") : "—"}</span>
        <span className="max-w-[78px] truncate text-[11px] font-black text-[#b7791f]">{record ? record.name : "שברו ראשונים!"}</span>
      </span>
    </span>
  );
}
