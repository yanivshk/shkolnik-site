"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { GROCERY_CITIES, GroceryCompare, ProductPicker, type GroceryCity, type GroceryMode, type Product } from "@/components/grocery-compare";
import { loadSaved, SavedListsSheet, SaveListDialog, storeSaved, type SavedList } from "@/components/saved-lists";

/** רשימת קניות אישית: נשמרת בדפדפן של המכשיר הזה (localStorage), בלי שרת ובלי חשבון */

type Item = { id: string; name: string; qty: number; done: boolean; product?: Product };

const KEY = "shopping-list-v1";
const CMP_KEY = "shopping-compare-v1";
const QUICK = ["חלב", "לחם", "ביצים", "גבינה לבנה", "עגבניות", "מלפפונים", "בננות", "תפוחים", "קפה", "אורז", "פסטה", "נייר טואלט"];

const load = (): Item[] => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => x && typeof x.name === "string").map((x) => ({ id: String(x.id), name: x.name, qty: Math.max(1, Number(x.qty) || 1), done: !!x.done, ...(x.product && typeof x.product.code === "string" && typeof x.product.name === "string" ? { product: { code: x.product.code, name: x.product.name, weighted: !!x.product.weighted } } : {}) })) : [];
  } catch { return []; }
};
const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const norm = (s: string) => s.trim().replace(/\s+/g, " ");

export function ShoppingList() {
  const [items, setItems] = useState<Item[]>([]);
  const [ready, setReady] = useState(false);
  const [text, setText] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  // השוואת מחירים: עיר, סניף/אונליין, פתוח/סגור — נשמרים במכשיר
  const [city, setCity] = useState<GroceryCity>("נס ציונה");
  const [mode, setMode] = useState<GroceryMode>("store");
  const [cmpOpen, setCmpOpen] = useState(false);
  const [picking, setPicking] = useState<string | null>(null);

  useEffect(() => {
    setItems(load()); setReady(true);
    try {
      const c = JSON.parse(localStorage.getItem(CMP_KEY) ?? "{}");
      if (GROCERY_CITIES.includes(c.city)) setCity(c.city);
      if (c.mode === "online") setMode("online");
      if (c.open) setCmpOpen(true);
    } catch { /* ignore */ }
  }, []);
  useEffect(() => { if (ready) try { localStorage.setItem(CMP_KEY, JSON.stringify({ city, mode, open: cmpOpen })); } catch { /* ignore */ } }, [city, mode, cmpOpen, ready]);
  const closePicker = useCallback(() => setPicking(null), []);
  // רשימות שמורות
  const [saved, setSavedState] = useState<SavedList[]>([]);
  const [dialog, setDialog] = useState<"save" | "lists" | null>(null);
  const closeDialog = useCallback(() => setDialog(null), []);
  useEffect(() => { setSavedState(loadSaved()); }, []);
  const setSaved = (l: SavedList[]) => { setSavedState(l); storeSaved(l); };
  const useList = (l: SavedList, mode: "replace" | "add") => {
    const fresh = l.items.map((i) => ({ id: uid(), name: i.name, qty: i.qty, done: false, ...(i.product ? { product: i.product } : {}) }));
    if (mode === "replace") setItems(fresh);
    else setItems((cur) => {
      const out = [...cur];
      for (const n of fresh) {
        const k = out.findIndex((x) => x.name === n.name);
        if (k < 0) out.unshift(n);
        else out[k] = { ...out[k], done: false, qty: Math.max(out[k].qty, n.qty), product: out[k].product ?? n.product };
      }
      return out;
    });
    setSaved(saved.map((x) => (x.id === l.id ? { ...x, usedAt: new Date().toISOString() } : x)));
    setDialog(null);
    setNote(mode === "replace" ? `נטענה „${l.name}“` : `נוספה „${l.name}“`);
  };
  useEffect(() => { if (ready) try { localStorage.setItem(KEY, JSON.stringify(items)); } catch { /* מצב פרטי — הרשימה תישאר עד סגירת הדף */ } }, [items, ready]);
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(null), 2200); return () => clearTimeout(t); }, [note]);

  /** הוספה: פריט שכבר ברשימה — מחזירים ל"לקנות" או מוסיפים כמות */
  const add = (raw: string) => {
    const name = norm(raw);
    if (!name) return;
    setItems((list) => {
      const hit = list.find((i) => i.name === name);
      if (!hit) return [{ id: uid(), name, qty: 1, done: false }, ...list];
      return list.map((i) => (i === hit ? (i.done ? { ...i, done: false } : { ...i, qty: i.qty + 1 }) : i));
    });
  };
  const submit = () => { add(text); setText(""); input.current?.focus(); };
  const update = (id: string, f: (i: Item) => Item) => setItems((l) => l.map((i) => (i.id === id ? f(i) : i)));
  const remove = (id: string) => setItems((l) => l.filter((i) => i.id !== id));

  const todo = items.filter((i) => !i.done);
  const done = items.filter((i) => i.done);
  const inList = new Set(todo.map((i) => i.name));

  const share = async () => {
    const body = `רשימת קניות:\n${todo.map((i) => `• ${i.name}${i.product ? ` (${i.product.name})` : ""}${i.qty > 1 ? ` ×${i.qty}` : ""}`).join("\n")}`;
    if (navigator.share) { try { await navigator.share({ text: body }); return; } catch (e) { if ((e as Error).name === "AbortError") return; } }
    try { await navigator.clipboard.writeText(body); setNote("הרשימה הועתקה"); } catch { window.prompt("העתיקו את הרשימה:", body); }
  };

  return (
    <div>
      {/* הוספה */}
      <section className="rounded-[var(--radius-card)] bg-gradient-to-br from-navy via-royal to-royal-2 p-3 shadow-[0_18px_40px_-20px_rgba(19,48,110,0.8)]">
        <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="flex gap-2">
          <label htmlFor="shop-add" className="sr-only">פריט חדש</label>
          <input
            id="shop-add"
            ref={input}
            value={text}
            onChange={(e) => setText(e.target.value)}
            enterKeyHint="done"
            autoComplete="off"
            maxLength={60}
            placeholder="מה צריך לקנות?"
            className="min-w-0 flex-1 rounded-xl border border-white/20 bg-white px-3 py-2.5 text-[16px] text-ink outline-none focus:border-gold"
          />
          <button type="submit" disabled={!norm(text)} className="shrink-0 rounded-xl bg-gold px-4 text-[15px] font-extrabold text-navy shadow-[0_6px_16px_-6px_rgba(0,0,0,.5)] disabled:opacity-60">הוספה</button>
        </form>
        <div className="no-scrollbar -mx-3 mt-2.5 flex gap-1.5 overflow-x-auto px-3" aria-label="הוספה מהירה">
          {QUICK.map((q) => {
            const on = inList.has(q);
            return (
              <button key={q} type="button" onClick={() => add(q)} disabled={on} className={`shrink-0 rounded-full border px-3 py-1 text-[13px] font-bold transition-colors ${on ? "border-gold/60 bg-gold/25 text-gold" : "border-white/25 bg-white/10 text-white"}`}>
                {on ? "✓ " : "+ "}{q}
              </button>
            );
          })}
        </div>
      </section>

      {/* רשימות שמורות */}
      {ready && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setDialog("save")} disabled={!items.length} className="flex items-center justify-center gap-1.5 rounded-xl border border-royal/15 bg-white px-3 py-2 text-[14px] font-bold text-royal shadow-[0_8px_20px_-16px_rgba(19,48,110,.6)] disabled:opacity-50">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 3h11l3 3v15H5zM8 3v6h8V3M8 21v-7h8v7" /></svg>
            שמירת הרשימה
          </button>
          <button type="button" onClick={() => setDialog("lists")} className="flex items-center justify-center gap-1.5 rounded-xl border border-royal/15 bg-white px-3 py-2 text-[14px] font-bold text-royal shadow-[0_8px_20px_-16px_rgba(19,48,110,.6)]">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 8v4l3 2M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5" /></svg>
            הרשימות שלי{saved.length ? ` (${saved.length})` : ""}
          </button>
        </div>
      )}
      {dialog === "save" && <SaveListDialog items={items.map((i) => ({ name: i.name, qty: i.qty, ...(i.product ? { product: i.product } : {}) }))} lists={saved} onClose={closeDialog} onSave={(l, name) => { setSaved(l); setDialog(null); setNote(`„${name}“ נשמרה`); }} />}
      {dialog === "lists" && <SavedListsSheet lists={saved} setLists={setSaved} hasCurrent={items.length > 0} onUse={useList} onClose={closeDialog} />}

      {/* לקנות */}
      <div className="mb-2 mt-5 flex items-center justify-between gap-2">
        <h2 className="text-[19px] font-extrabold text-navy">לקנות <span className="text-[14px] font-bold text-muted">({todo.length})</span></h2>
        {todo.length > 0 && (
          <span className="relative">
            <button type="button" onClick={share} className="inline-flex items-center gap-1.5 rounded-full border border-royal/15 bg-royal/[0.05] px-3 py-1 text-[13px] font-bold text-royal">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 3v12M8 7l4-4 4 4" /><path d="M8 10H6a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1h-2" /></svg>
              שליחת הרשימה
            </button>
          </span>
        )}
      </div>
      <div className="overflow-hidden rounded-[var(--radius-card)] border border-royal/10 bg-white shadow-[0_14px_40px_-24px_rgba(19,48,110,.45)]">
        {!ready ? (
          <p className="p-4 text-[14px] text-muted">טוען…</p>
        ) : todo.length === 0 ? (
          <p className="p-5 text-center text-[14px] text-muted">{done.length ? "קנית הכול 🎉" : "הרשימה ריקה — הוסיפו פריט למעלה"}</p>
        ) : (
          <ul className="divide-y divide-line">
            {todo.map((i) => (
              <li key={i.id} className="flex items-center gap-2 px-3 py-2">
                <button type="button" onClick={() => update(i.id, (x) => ({ ...x, done: true }))} aria-label={`סימון ${i.name} כנקנה`} className="grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 border-royal/35 text-transparent hover:border-up hover:text-up">
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m5 12 5 5 9-10" /></svg>
                </button>
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-[16px] font-semibold text-ink">{i.name}</span>
                  <button type="button" onClick={() => setPicking(i.id)} className={`block max-w-full truncate text-right text-[11.5px] font-semibold ${i.product ? "text-muted" : "text-royal"}`}>
                    {i.product ? `🔎 ${i.product.name}` : "+ בחירת מוצר להשוואת מחירים"}
                  </button>
                </span>
                <span className="flex shrink-0 items-center rounded-full bg-royal/[0.06]" aria-label={`כמות: ${i.qty}`}>
                  <button type="button" onClick={() => update(i.id, (x) => ({ ...x, qty: Math.max(1, x.qty - 1) }))} disabled={i.qty <= 1} aria-label={`הפחתת כמות ${i.name}`} className="grid h-8 w-8 place-items-center text-[18px] font-bold text-royal disabled:opacity-30">−</button>
                  <span className="tabular w-5 text-center text-[14px] font-extrabold text-navy">{i.qty}</span>
                  <button type="button" onClick={() => update(i.id, (x) => ({ ...x, qty: Math.min(99, x.qty + 1) }))} aria-label={`הוספת כמות ${i.name}`} className="grid h-8 w-8 place-items-center text-[18px] font-bold text-royal">+</button>
                </span>
                <button type="button" onClick={() => remove(i.id)} aria-label={`מחיקת ${i.name}`} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[18px] leading-none text-faint hover:bg-down/10 hover:text-down">×</button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* איפה הכי זול? */}
      {ready && todo.length > 0 && (
        <section className="mt-5">
          <button type="button" onClick={() => setCmpOpen((v) => !v)} aria-expanded={cmpOpen} className="flex w-full items-center justify-between gap-2 rounded-[var(--radius-card)] bg-gradient-to-l from-gold to-[#ffe27a] px-4 py-3 text-[16px] font-extrabold text-navy shadow-[0_12px_26px_-14px_rgba(185,140,0,0.9)] ring-1 ring-gold-deep/30">
            <span className="flex items-center gap-2">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6.2" /><circle cx="10" cy="20" r="1.3" /><circle cx="17" cy="20" r="1.3" /></svg>
              איפה הכי זול?
            </span>
            <span className="text-[13px] font-bold">{cmpOpen ? "הסתרה ▲" : "השוואת מחירים ▼"}</span>
          </button>
          {cmpOpen && (
            <div className="mt-3">
              <GroceryCompare items={todo} city={city} setCity={setCity} mode={mode} setMode={setMode} onPickProduct={setPicking} />
            </div>
          )}
        </section>
      )}
      {picking && (() => {
        const it = items.find((x) => x.id === picking);
        return it ? <ProductPicker item={it} city={city} mode={mode} onClose={closePicker} onPick={(p) => { update(it.id, (x) => { const { product: _old, ...rest } = x; return p ? { ...rest, product: p } : rest; }); setPicking(null); }} /> : null;
      })()}

      {/* נקנו */}
      {done.length > 0 && (
        <>
          <div className="mb-2 mt-5 flex items-center justify-between gap-2">
            <h2 className="text-[17px] font-extrabold text-navy">נקנו <span className="text-[14px] font-bold text-muted">({done.length})</span></h2>
            <button type="button" onClick={() => setItems((l) => l.filter((i) => !i.done))} className="rounded-full px-3 py-1 text-[13px] font-bold text-down hover:bg-down/10">ניקוי מה שנקנה</button>
          </div>
          <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-royal/10 bg-white/70">
            {done.map((i) => (
              <li key={i.id} className="flex items-center gap-2 px-3 py-2">
                <button type="button" onClick={() => update(i.id, (x) => ({ ...x, done: false }))} aria-label={`החזרת ${i.name} לרשימה`} className="grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 border-up bg-up text-white">
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m5 12 5 5 9-10" /></svg>
                </button>
                <span className="min-w-0 flex-1 break-words text-[15px] text-faint line-through">{i.name}{i.qty > 1 ? ` ×${i.qty}` : ""}</span>
                <button type="button" onClick={() => remove(i.id)} aria-label={`מחיקת ${i.name}`} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[18px] leading-none text-faint hover:bg-down/10 hover:text-down">×</button>
              </li>
            ))}
          </ul>
        </>
      )}

      {ready && items.length > 0 && (
        <div className="mt-4 text-center">
          <button type="button" onClick={() => { if (window.confirm("למחוק את כל הרשימה?")) setItems([]); }} className="text-[13px] font-semibold text-muted underline-offset-2 hover:underline">מחיקת כל הרשימה</button>
        </div>
      )}

      {note && <p role="status" className="fixed inset-x-0 bottom-6 z-[60] mx-auto w-fit max-w-[90vw] rounded-xl bg-navy px-4 py-2 text-[14px] font-bold text-white shadow-[0_12px_30px_-10px_rgba(11,26,63,.8)]">{note}</p>}

      <p className="mb-6 mt-4 rounded-xl bg-gold-soft/60 px-3 py-2 text-[11.5px] leading-relaxed text-ink/80">
        הרשימה והרשימות השמורות נשמרות בדפדפן של המכשיר הזה בלבד. כדי לשלוח אותה למישהו, לחצו על „שליחת הרשימה“. בהשוואת המחירים נשלחים לשרת רק קודי המוצרים והכמויות.
      </p>
    </div>
  );
}
