"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

/** "איפה הכי זול?" — בחירת מוצר מדויק לכל פריט, והשוואת מחיר הסל בין הרשתות בעיר (מקבצי השקיפות של הרשתות) */

export const GROCERY_CITIES = ["נס ציונה", "חולון", "אשדוד", "ראשון לציון", "כפר סבא"] as const;
export type GroceryCity = (typeof GROCERY_CITIES)[number];
export type GroceryMode = "store" | "online";
export type Product = { code: string; name: string; weighted?: boolean };
export type CompareItem = { id: string; name: string; qty: number; product?: Product };

const ils = (n: number) => `₪${n.toFixed(2)}`;
const fmtAt = (iso: string) => new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));

/* ---------------- בחירת מוצר ---------------- */

type Hit = { code: string; name: string; weighted: boolean; chains: number; min: number; max: number };

export function ProductPicker({ item, city, mode, onPick, onClose }: { item: CompareItem; city: GroceryCity; mode: GroceryMode; onPick: (p: Product | undefined) => void; onClose: () => void }) {
  const [q, setQ] = useState(item.product ? item.name : item.name);
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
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

  useEffect(() => {
    const t = q.trim();
    if (t.length < 2) { setHits(null); setBusy(false); return; }
    setBusy(true); setErr(null);
    let live = true;
    const id = setTimeout(async () => {
      try {
        const r = await fetch(`/api/grocery/search?${new URLSearchParams({ city, mode, q: t })}`);
        if (!r.ok) throw new Error();
        const d = (await r.json()) as { results: Hit[] };
        if (live) setHits(d.results);
      } catch { if (live) setErr("לא הצלחנו לטעון מוצרים כרגע. נסו שוב בעוד רגע."); }
      if (live) setBusy(false);
    }, 350);
    return () => { live = false; clearTimeout(id); };
  }, [q, city, mode]);

  if (!vv) return null;
  return createPortal(
    <div className="fixed inset-0 z-[70]" dir="rtl">
      <button type="button" aria-label="סגירה" onClick={onClose} className="absolute inset-0 bg-[#0b1a3f]/45 backdrop-blur-[2px]" />
      <div role="dialog" aria-label={`בחירת מוצר: ${item.name}`} className="absolute inset-x-3 mx-auto flex max-w-[440px] flex-col overflow-hidden rounded-2xl bg-white text-ink shadow-[0_24px_60px_-20px_rgba(11,26,63,0.7)]" style={{ top: vv.top + 10, maxHeight: vv.height - 20 }}>
        <div className="shrink-0 border-b border-line p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <label htmlFor="prod-q" className="text-[13px] font-bold text-navy">איזה „{item.name}“? בחרו מוצר מדויק להשוואה</label>
            <button type="button" onClick={onClose} aria-label="סגירה" className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-royal/[0.07] text-[18px] leading-none text-navy">×</button>
          </div>
          <input id="prod-q" value={q} onChange={(e) => setQ(e.target.value)} enterKeyHint="search" autoComplete="off" placeholder="למשל: חלב תנובה 3% 1 ליטר" className="w-full rounded-xl border border-line bg-white px-3 py-2.5 text-[16px] outline-none focus:border-royal" />
          <p role="status" className="min-h-[18px] px-1 pt-1 text-[12px] font-semibold text-muted">
            {busy ? `מחפש בסניפים ב${city}… (בפעם הראשונה אחרי עדכון המחירים זה יכול לקחת עד שתי דקות)` : err ?? (hits && !hits.length ? "לא נמצא מוצר — נסו מילה אחרת" : `מוצרים שנמכרים בסניפים ב${city}`)}
          </p>
        </div>
        <ul className="min-h-0 overflow-y-auto overscroll-contain p-2">
          {item.product && (
            <li><button type="button" onClick={() => onPick(undefined)} className="mb-1 w-full rounded-lg px-2 py-2 text-right text-[13px] font-bold text-down hover:bg-down/10">ביטול הבחירה ({item.product.name})</button></li>
          )}
          {hits?.map((h) => (
            <li key={h.code}>
              <button type="button" onClick={() => onPick({ code: h.code, name: h.name, weighted: h.weighted })} aria-pressed={item.product?.code === h.code} className={`w-full rounded-lg px-2 py-2 text-right hover:bg-royal/[0.06] ${item.product?.code === h.code ? "bg-royal/10" : ""}`}>
                <span className="block text-[15px] font-semibold text-ink">{h.name}{h.weighted ? " · לק״ג" : ""}</span>
                <span className="block text-[12px] text-muted">
                  ב-{h.chains} {h.chains === 1 ? "רשת" : "רשתות"} · {h.min === h.max ? ils(h.min) : `${ils(h.min)}–${ils(h.max)}`}{!h.weighted && /^\d{8,}$/.test(h.code) ? ` · ברקוד ${h.code}` : ""}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>,
    document.body,
  );
}

/* ---------------- השוואה ---------------- */

type Line = { total: number; unit: number; promo: string | null } | null;
type Result = { chain: string; chainName: string; color: string; branch: string; fileAt: string; total: number; missing: string[]; lines: Record<string, Line> };
type CompareResp = { maxAgeH: number; oldest: string | null; newest: string | null; failed: string[]; stale: string[]; invalid: string[]; results: Result[] };

/** מוצרים חסרים — תגיות אדומות בולטות */
function MissingChips({ names, dark = false }: { names: string[]; dark?: boolean }) {
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1">
      <span className={`inline-flex items-center gap-1 text-[12px] font-extrabold ${dark ? "text-[#ffb3c4]" : "text-down"}`}>
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden><circle cx="12" cy="12" r="9" /><path d="M12 7v6M12 16.5v.5" /></svg>
        חסר:
      </span>
      {names.map((n) => <span key={n} className={`rounded-full px-2 py-0.5 text-[12px] font-bold ${dark ? "bg-white text-down" : "bg-down/10 text-down ring-1 ring-down/30"}`}>{n}</span>)}
    </div>
  );
}

function Dot({ c }: { c: string }) { return <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: c }} />; }

export function GroceryCompare({ items, city, setCity, mode, setMode, onPickProduct }: { items: CompareItem[]; city: GroceryCity; setCity: (c: GroceryCity) => void; mode: GroceryMode; setMode: (m: GroceryMode) => void; onPickProduct: (id: string) => void }) {
  const chosen = items.filter((i) => i.product);
  const without = items.filter((i) => !i.product);
  const basketKey = JSON.stringify([city, mode, chosen.map((i) => [i.product!.code, i.qty])]);
  const [data, setData] = useState<CompareResp | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState(true);
  const req = useRef(0);

  useEffect(() => {
    if (!chosen.length) { setData(null); return; }
    const n = ++req.current;
    setBusy(true); setErr(null);
    const id = setTimeout(async () => {
      try {
        const r = await fetch("/api/grocery/compare", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ city, mode, items: chosen.map((i) => ({ code: i.product!.code, qty: i.qty })) }) });
        if (!r.ok) throw new Error();
        const d = (await r.json()) as CompareResp;
        if (n === req.current) setData(d);
      } catch { if (n === req.current) setErr("לא הצלחנו לבדוק מחירים כרגע. נסו שוב בעוד רגע."); }
      if (n === req.current) setBusy(false);
    }, 400);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [basketKey]);

  const nameOf = useMemo(() => new Map(chosen.map((i) => [i.product!.code, i.product!.name])), [chosen]);
  const results = data?.results ?? [];
  const best = results[0], worst = results.at(-1);
  // הסל השלם הזול ביותר: הרשת הזולה מבין אלה שיש בהן את כל המוצרים
  const fullBest = results.find((r) => !r.missing.length);

  return (
    <div>
      {/* עיר + סניף/אונליין */}
      <div className="mb-3 flex items-center justify-between gap-2">
        <label className="relative inline-flex items-center gap-1 rounded-full border border-royal/15 bg-royal/[0.05] px-3 py-1.5 text-[14px] font-bold text-navy">
          <svg viewBox="0 0 24 24" className="h-4 w-4 text-gold" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10zM12 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4z" /></svg>
          <span>{city}</span>
          <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="m6 9 6 6 6-6" /></svg>
          <select value={city} onChange={(e) => setCity(e.target.value as GroceryCity)} aria-label="עיר" className="absolute inset-0 cursor-pointer opacity-0">
            {GROCERY_CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <div role="tablist" aria-label="אופן קנייה" className="grid grid-cols-2 gap-1 rounded-xl bg-royal/[0.06] p-1">
          {(["store", "online"] as const).map((m) => (
            <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)} className={`rounded-lg px-3 py-1.5 text-[13px] font-bold ${mode === m ? "bg-white text-navy shadow-sm" : "text-royal"}`}>{m === "store" ? "בסניף" : "אונליין"}</button>
          ))}
        </div>
      </div>

      {without.length > 0 && (
        <div className="mb-3 rounded-xl border border-gold/50 bg-gold-soft/40 px-3 py-2 text-[13px] text-ink">
          <p className="font-bold text-navy">כדי להשוות, בחרו מוצר מדויק {without.length === 1 ? "לפריט" : `ל-${without.length} פריטים`}:</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {without.map((i) => <button key={i.id} type="button" onClick={() => onPickProduct(i.id)} className="rounded-full border border-royal/20 bg-white px-2.5 py-1 text-[13px] font-bold text-royal">🔎 {i.name}</button>)}
          </div>
        </div>
      )}

      {!chosen.length ? null : busy && !data ? (
        <div className="rounded-[var(--radius-card)] border border-royal/10 bg-white p-5 text-center text-[14px] text-muted">
          <span className="live-dot mb-2 inline-block h-2 w-2 rounded-full bg-royal" /><br />
          בודק מחירים בסניפים ב{city}…<br /><span className="text-[12px]">בפעם הראשונה אחרי עדכון המחירים זה יכול לקחת עד שתי דקות</span>
        </div>
      ) : err ? (
        <p role="alert" className="rounded-xl bg-down/10 px-3 py-2 text-[13px] font-semibold text-down">{err}</p>
      ) : best && worst ? (
        <div className={busy ? "opacity-60 transition-opacity" : ""}>
          <section className="relative isolate overflow-hidden rounded-[var(--radius-card)] bg-gradient-to-br from-navy via-royal to-royal-2 p-4 text-white shadow-[0_18px_40px_-20px_rgba(19,48,110,0.8)]">
            <div className="maccabi-stripes absolute inset-0 -z-10 opacity-50" />
            <p className="text-[13px] font-semibold text-white/75">הכי זול לרשימה שלך ({chosen.length} מוצרים){mode === "online" ? " · אונליין, בלי דמי משלוח" : ""}</p>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[24px] font-black leading-tight"><Dot c={best.color} />{best.chainName} <span className="text-[14px] font-semibold text-white/75">{best.branch}</span></p>
            <p className="tabular mt-1 text-[34px] font-black leading-none text-gold">{ils(best.total)}</p>
            <p className="mt-1.5 text-[13px] text-white/85">
              {results.length > 1 ? `חוסך ${ils(worst.total - best.total)} מול ${worst.chainName}` : "רשת אחת בלבד מוכרת את המוצרים"}
              {best.missing.length ? "" : " · כל המוצרים נמצאים"}
            </p>
            {best.missing.length > 0 && <MissingChips names={best.missing.map((c) => nameOf.get(c) ?? c)} dark />}
          </section>

          <h3 className="mb-2 mt-5 text-[18px] font-extrabold text-navy">כל הרשתות ב{city}</h3>
          <ol className="space-y-2">
            {results.map((r, i) => (
              <li key={r.chain} className={`relative flex items-center gap-3 overflow-hidden rounded-[var(--radius-card)] px-3 py-2.5 ${r === fullBest ? "full-best border-2 border-up/50 pt-6" : "border border-royal/10 bg-white"}`}>
                {r === fullBest && <span className="absolute right-3 top-1.5 inline-flex items-center gap-1 rounded-full bg-up px-2 py-0.5 text-[11px] font-extrabold text-white shadow-sm">✓ הסל המלא הזול ביותר</span>}
                <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-[15px] font-black ${i === 0 ? "bg-gold text-navy" : "bg-royal/[0.07] text-royal"}`}>{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-1.5 text-[16px] font-extrabold text-ink"><Dot c={r.color} />{r.chainName} <span className="text-[12px] font-semibold text-muted">{r.branch}</span></p>
                  {r.missing.length ? <MissingChips names={r.missing.map((c) => nameOf.get(c) ?? c)} /> : <p className="text-[12px] font-semibold text-up">כל המוצרים נמצאים</p>}
                  <p className="text-[11px] text-faint">מחירים מ-{fmtAt(r.fileAt)}</p>
                </div>
                <div className="shrink-0 text-left">
                  <p className="tabular text-[17px] font-black text-navy">{ils(r.total)}</p>
                  {i > 0 && <p className="tabular text-[11.5px] text-down">+{ils(r.total - best.total)}</p>}
                </div>
              </li>
            ))}
          </ol>

          <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="mb-2 mt-5 flex w-full items-center justify-between text-[18px] font-extrabold text-navy">מחיר כל מוצר <span className="text-[13px] font-bold text-royal">{open ? "הסתרה ▲" : "הצגה ▼"}</span></button>
          {open && (
            <div className="overflow-x-auto rounded-[var(--radius-card)] border border-royal/10 bg-white">
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="bg-royal/[0.05] text-navy">
                    <th className="sticky right-0 z-10 bg-[#eef2fa] px-2 py-2 text-right font-extrabold">מוצר</th>
                    {results.map((r) => <th key={r.chain} className="whitespace-nowrap px-2 py-2 text-center font-extrabold"><span className="flex items-center justify-center gap-1"><Dot c={r.color} />{r.chainName}</span></th>)}
                  </tr>
                </thead>
                <tbody>
                  {chosen.map((i) => {
                    const code = i.product!.code;
                    const vals = results.map((r) => r.lines[code]?.total ?? Infinity);
                    const min = Math.min(...vals);
                    return (
                      <tr key={i.id} className="border-t border-line">
                        <td className="sticky right-0 z-10 min-w-[130px] max-w-[170px] bg-white px-2 py-1.5 text-ink">{i.product!.name}{i.qty > 1 ? <span className="text-muted"> ×{i.qty}{i.product!.weighted ? " ק״ג" : ""}</span> : i.product!.weighted ? <span className="text-muted"> · ק״ג</span> : ""}</td>
                        {results.map((r) => {
                          const l = r.lines[code];
                          return (
                            <td key={r.chain} className={`tabular whitespace-nowrap px-2 py-1.5 text-center ${!l ? "" : l.total === min ? "font-extrabold text-up" : "text-ink"}`} title={l?.promo ? `מבצע: ${l.promo}` : undefined}>
                              {!l ? <span className="inline-block rounded-md bg-down/12 px-1.5 py-0.5 text-[11.5px] font-extrabold text-down ring-1 ring-down/30">חסר</span> : l.total.toFixed(2)}
                              {l?.promo && <span className="block text-[9.5px] font-bold text-gold-deep">מבצע</span>}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                  <tr className="border-t-2 border-royal/20 bg-gold-soft/50">
                    <td className="sticky right-0 z-10 bg-[#fdf6d8] px-2 py-2 font-extrabold text-navy">סה״כ</td>
                    {results.map((r, i) => <td key={r.chain} className={`tabular whitespace-nowrap px-2 py-2 text-center font-black ${i === 0 ? "text-up" : "text-navy"}`}>{r.total.toFixed(2)}{r.missing.length > 0 && <span className="block text-[10px] font-semibold text-down">חסר {r.missing.length}</span>}</td>)}
                  </tr>
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-3 rounded-xl bg-gold-soft/60 px-3 py-2 text-[11.5px] leading-relaxed text-ink/80">
            מחירים מקבצי המחירים הרשמיים של הרשתות (חוק המזון — שקיפות מחירים){data?.oldest && data.newest ? `, קבצים מ-${fmtAt(data.oldest)}${data.oldest.slice(0, 16) !== data.newest.slice(0, 16) ? ` עד ${fmtAt(data.newest)}` : ""}` : ""}. סניף שקובץ המחירים שלו ישן מ-{data?.maxAgeH ?? 48} שעות לא נכלל, וכל חישוב נבדק אוטומטית (סכום השורות, ומבצע לא מייקר). כולל מבצעים לכלל הלקוחות שאפשר לחשב בוודאות, בלי מבצעי מועדון וקופונים. לכל רשת מוצג הסניף הזול שלה בעיר. ירקות ופירות — מחיר לק״ג. מוצר שאין בסופר מסומן „חסר“.
            {mode === "online" ? " באונליין: המחיר בלי דמי משלוח." : ""}
            {" "}לא נכללות: ויקטורי, קרפור (מגה), יינות ביתן, חצי חינם וסופר-פארם — האתרים שלהן לא מאפשרים גישה.
            {data?.failed.length ? ` לא זמינים כרגע: ${data.failed.join(", ")}.` : ""}
            {data?.stale.length ? ` לא עודכנו מעל ${data.maxAgeH} שעות (לא נכללו): ${data.stale.join(", ")}.` : ""}
            {data?.invalid.length ? ` נפסלו בבדיקה האוטומטית: ${data.invalid.join(", ")}.` : ""}
          </p>
        </div>
      ) : data ? (
        <p className="rounded-xl bg-white px-3 py-3 text-[13.5px] text-muted">לא נמצאו המוצרים שבחרתם בסניפים ב{city}.</p>
      ) : null}
    </div>
  );
}
