"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { Product } from "@/components/grocery-compare";

/** רשימות קניות שמורות: שם, תאריך, פריטים (כולל מוצר מדויק וכמות), וסימון "קבועה" לקנייה חוזרת. נשמר בדפדפן של המכשיר */

export type SavedItem = { name: string; qty: number; product?: Product };
export type SavedList = { id: string; name: string; savedAt: string; usedAt?: string; pinned?: boolean; items: SavedItem[] };

const KEY = "shopping-saved-v1";
const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const fmtDate = (iso: string) => new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", day: "numeric", month: "numeric", year: "2-digit" }).format(new Date(iso));

export function loadSaved(): SavedList[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(v)) return [];
    return v.filter((l) => l && typeof l.name === "string" && Array.isArray(l.items)).map((l) => ({
      id: String(l.id), name: l.name.slice(0, 40), savedAt: String(l.savedAt), usedAt: l.usedAt ? String(l.usedAt) : undefined, pinned: !!l.pinned,
      items: l.items.filter((i: SavedItem) => i && typeof i.name === "string").map((i: SavedItem) => ({ name: i.name, qty: Math.max(1, Number(i.qty) || 1), ...(i.product && typeof i.product.code === "string" ? { product: { code: i.product.code, name: String(i.product.name), weighted: !!i.product.weighted } } : {}) })),
    }));
  } catch { return []; }
}
export function storeSaved(lists: SavedList[]) {
  try { localStorage.setItem(KEY, JSON.stringify(lists)); } catch { /* מצב פרטי */ }
}

/** "קבועות" קודם, ואז לפי שימוש/שמירה אחרונים */
const ordered = (lists: SavedList[]) => [...lists].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || (b.usedAt ?? b.savedAt).localeCompare(a.usedAt ?? a.savedAt));

/** חלון שמירת הרשימה הנוכחית בשם. שם קיים — מעדכן את הרשימה השמורה באותו שם */
export function SaveListDialog({ items, lists, onSave, onClose }: { items: SavedItem[]; lists: SavedList[]; onSave: (lists: SavedList[], name: string) => void; onClose: () => void }) {
  const [name, setName] = useState(`רשימה ${fmtDate(new Date().toISOString())}`);
  const [pinned, setPinned] = useState(false);
  const clean = name.trim().replace(/\s+/g, " ").slice(0, 40);
  const existing = lists.find((l) => l.name === clean);
  useEffect(() => { if (existing) setPinned(!!existing.pinned); }, [existing]);
  const save = () => {
    if (!clean) return;
    const now = new Date().toISOString();
    const next = existing
      ? lists.map((l) => (l.id === existing.id ? { ...l, items, savedAt: now, pinned } : l))
      : [{ id: uid(), name: clean, savedAt: now, pinned, items }, ...lists];
    onSave(next, clean);
  };
  return (
    <Sheet label="שמירת הרשימה" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); save(); }} className="p-3">
        <label htmlFor="list-name" className="mb-1.5 block text-[13px] font-bold text-navy">שם לרשימה ({items.length} פריטים)</label>
        <input id="list-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoFocus enterKeyHint="done" autoComplete="off" className="w-full rounded-xl border border-line bg-white px-3 py-2.5 text-[16px] outline-none focus:border-royal" />
        {existing && <p className="mt-1 px-1 text-[12px] font-semibold text-gold-deep">כבר יש רשימה בשם הזה — היא תעודכן לרשימה הנוכחית</p>}
        <label className="mt-3 flex items-center gap-2 rounded-xl bg-royal/[0.05] px-3 py-2.5 text-[14px] font-semibold text-ink">
          <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} className="h-5 w-5 accent-[#1d4aa8]" />
          ⭐ רשימה קבועה לקנייה חוזרת (תופיע ראשונה)
        </label>
        <div className="mt-3 flex gap-2">
          <button type="submit" disabled={!clean} className="flex-1 rounded-xl bg-gold py-2.5 text-[15px] font-extrabold text-navy disabled:opacity-60">{existing ? "עדכון" : "שמירה"}</button>
          <button type="button" onClick={onClose} className="rounded-xl px-4 py-2.5 text-[15px] font-bold text-muted">ביטול</button>
        </div>
      </form>
    </Sheet>
  );
}

/** כל הרשימות השמורות: קנייה חוזרת (החלפת הרשימה הנוכחית), הוספה לרשימה הנוכחית, קבועה, שינוי שם ומחיקה */
export function SavedListsSheet({ lists, setLists, hasCurrent, onUse, onClose }: { lists: SavedList[]; setLists: (l: SavedList[]) => void; hasCurrent: boolean; onUse: (l: SavedList, mode: "replace" | "add") => void; onClose: () => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const patch = (id: string, f: (l: SavedList) => SavedList) => setLists(lists.map((l) => (l.id === id ? f(l) : l)));
  return (
    <Sheet label="הרשימות שלי" onClose={onClose}>
      <div className="min-h-0 overflow-y-auto overscroll-contain p-3">
        {!lists.length ? (
          <p className="p-4 text-center text-[14px] text-muted">עוד אין רשימות שמורות. בנו רשימה ולחצו „שמירת הרשימה“.</p>
        ) : (
          <ul className="space-y-2">
            {ordered(lists).map((l) => (
              <li key={l.id} className={`rounded-xl border px-3 py-2.5 ${l.pinned ? "border-gold/60 bg-gold-soft/30" : "border-royal/10 bg-white"}`}>
                <div className="flex items-start gap-2">
                  <button type="button" onClick={() => patch(l.id, (x) => ({ ...x, pinned: !x.pinned }))} aria-label={l.pinned ? `ביטול קבועה: ${l.name}` : `סימון כקבועה: ${l.name}`} aria-pressed={!!l.pinned} className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-[17px] ${l.pinned ? "" : "opacity-35 grayscale"}`}>⭐</button>
                  <div className="min-w-0 flex-1">
                    {renaming?.id === l.id ? (
                      <form onSubmit={(e) => { e.preventDefault(); const n = renaming.name.trim().slice(0, 40); if (n) patch(l.id, (x) => ({ ...x, name: n })); setRenaming(null); }} className="flex gap-1.5">
                        <input value={renaming.name} onChange={(e) => setRenaming({ id: l.id, name: e.target.value })} maxLength={40} autoFocus aria-label="שם חדש" className="min-w-0 flex-1 rounded-lg border border-line px-2 py-1 text-[15px] outline-none focus:border-royal" />
                        <button type="submit" className="rounded-lg bg-royal px-2.5 text-[13px] font-bold text-white">שמירה</button>
                      </form>
                    ) : (
                      <button type="button" onClick={() => setOpen(open === l.id ? null : l.id)} aria-expanded={open === l.id} className="block w-full text-right">
                        <span className="block break-words text-[16px] font-extrabold text-ink">{l.name}</span>
                        <span className="block text-[12px] text-muted">{l.items.length} פריטים · נשמרה {fmtDate(l.savedAt)}{l.usedAt ? ` · שימוש אחרון ${fmtDate(l.usedAt)}` : ""} {open === l.id ? "▲" : "▼"}</span>
                      </button>
                    )}
                  </div>
                </div>
                {open === l.id && (
                  <ul className="mt-2 rounded-lg bg-night px-2.5 py-1.5 text-[13.5px] text-ink">
                    {l.items.map((i, k) => <li key={k} className="py-0.5">• {i.name}{i.qty > 1 ? ` ×${i.qty}` : ""}{i.product ? <span className="text-muted"> ({i.product.name})</span> : ""}</li>)}
                  </ul>
                )}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <button type="button" onClick={() => onUse(l, "replace")} className="rounded-full bg-gold px-3 py-1 text-[13px] font-extrabold text-navy">🔁 קנייה חוזרת</button>
                  {hasCurrent && <button type="button" onClick={() => onUse(l, "add")} className="rounded-full border border-royal/20 bg-white px-3 py-1 text-[13px] font-bold text-royal">+ הוספה לרשימה הנוכחית</button>}
                  <button type="button" onClick={() => setRenaming({ id: l.id, name: l.name })} className="rounded-full px-2.5 py-1 text-[13px] font-semibold text-muted">שינוי שם</button>
                  <button type="button" onClick={() => { if (window.confirm(`למחוק את „${l.name}“?`)) setLists(lists.filter((x) => x.id !== l.id)); }} className="rounded-full px-2.5 py-1 text-[13px] font-semibold text-down">מחיקה</button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 px-1 text-[11.5px] leading-relaxed text-muted">„קנייה חוזרת“ מחליפה את הרשימה הנוכחית ברשימה השמורה, עם כל הפריטים מסומנים „לקנות“. הרשימות נשמרות בדפדפן של המכשיר הזה.</p>
      </div>
    </Sheet>
  );
}

/** חלון צף (כמו בחירת מיקום/מוצר): צמוד לחלק הנראה של המסך, מעל המקלדת */
function Sheet({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) {
  const [vv, setVv] = useState<{ top: number; height: number } | null>(null);
  useLayoutEffect(() => {
    const v = window.visualViewport;
    const fit = () => setVv({ top: v?.offsetTop ?? 0, height: v?.height ?? window.innerHeight });
    fit();
    const root = document.documentElement, prev = root.style.overflow;
    root.style.overflow = "hidden";
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    v?.addEventListener("resize", fit); v?.addEventListener("scroll", fit); document.addEventListener("keydown", key);
    return () => { root.style.overflow = prev; v?.removeEventListener("resize", fit); v?.removeEventListener("scroll", fit); document.removeEventListener("keydown", key); };
  }, [onClose]);
  if (!vv) return null;
  return createPortal(
    <div className="fixed inset-0 z-[70]" dir="rtl">
      <button type="button" aria-label="סגירה" onClick={onClose} className="absolute inset-0 bg-[#0b1a3f]/45 backdrop-blur-[2px]" />
      <div role="dialog" aria-label={label} className="absolute inset-x-3 mx-auto flex max-w-[440px] flex-col overflow-hidden rounded-2xl bg-white text-ink shadow-[0_24px_60px_-20px_rgba(11,26,63,0.7)]" style={{ top: vv.top + 10, maxHeight: vv.height - 20 }}>
        <div className="flex shrink-0 items-center justify-between border-b border-line px-3 py-2.5">
          <h2 className="text-[16px] font-extrabold text-navy">{label}</h2>
          <button type="button" onClick={onClose} aria-label="סגירה" className="grid h-8 w-8 place-items-center rounded-full bg-royal/[0.07] text-[18px] leading-none text-navy">×</button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
