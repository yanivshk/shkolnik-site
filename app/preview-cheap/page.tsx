"use client";

/* הדמיה בלבד (לא למיזוג): מסך "איפה הכי זול?" — 3 דוגמאות, ?v=1/2/3. מחירים אמיתיים מקבצי הרשתות, נס ציונה, 07.12, בלי מבצעים */

import { useEffect, useState } from "react";
import { SubPage } from "@/components/subpage";

type Store = { key: string; chain: string; branch: string; color: string };
const STORES: Store[] = [
  { key: "sh", chain: "שופרסל", branch: "יוניברס · הפטיש", color: "#d6182a" },
  { key: "yo", chain: "יוחננוף", branch: "נס ציונה", color: "#1a7f3c" },
  { key: "sb", chain: "סופר ברקת", branch: "נס ציונה", color: "#7a3fa0" },
];
type Row = { name: string; qty: number; unit?: string; p: Record<string, number | null> };
const ROWS: Row[] = [
  { name: "חלב תנובה 3% קרטון 1 ל׳", qty: 2, p: { sh: 7.35, yo: 7.35, sb: 7.35 } },
  { name: "קוטג׳ תנובה 3% 250 ג׳", qty: 2, p: { sh: 5.9, yo: 6.1, sb: 6.7 } },
  { name: "במבה מארז 6×40 ג׳", qty: 1, p: { sh: 17.9, yo: 15.9, sb: 15.9 } },
  { name: "קפה נמס עלית 200 ג׳", qty: 1, p: { sh: 25.9, yo: 25.9, sb: 25.9 } },
  { name: "לחם דגנים פלוס 500 ג׳", qty: 1, p: { sh: 15.9, yo: 14.5, sb: 15.9 } },
  { name: "טחינה גולמית אל ארז 1 ק״ג", qty: 1, p: { sh: 32.9, yo: 29.9, sb: 32.9 } },
  { name: "ביצים L ‏12 יח׳", qty: 1, p: { sh: null, yo: 14.54, sb: 14.54 } },
  { name: "עגבניה", qty: 1, unit: "ק״ג", p: { sh: 6.9, yo: 7.9, sb: null } },
  { name: "בננה", qty: 1, unit: "ק״ג", p: { sh: 8.9, yo: 6.9, sb: 9.9 } },
  { name: "מלפפון", qty: 1, unit: "ק״ג", p: { sh: 6.9, yo: 6.9, sb: 6.9 } },
];
const ils = (n: number) => `₪${n.toFixed(2)}`;
const total = (k: string) => ROWS.reduce((s, r) => s + (r.p[k] ?? 0) * r.qty, 0);
const missing = (k: string) => ROWS.filter((r) => r.p[k] == null).map((r) => r.name);
const cheapestIn = (r: Row) => Math.min(...STORES.map((s) => r.p[s.key] ?? Infinity));
// השוואה הוגנת: מוצר שחסר בסופר נספר לפי המחיר הזול שלו בסופר אחר (״כולל השלמה״)
const fill = (k: string) => ROWS.reduce((s, r) => s + (r.p[k] == null ? cheapestIn(r) * r.qty : 0), 0);
const ranked = [...STORES].map((s) => ({ ...s, own: total(s.key), total: total(s.key) + fill(s.key), missing: missing(s.key) })).sort((a, b) => a.total - b.total);
// פיצול לשני סופרים: כל מוצר בזול מבין השניים
const pairs = STORES.flatMap((a, i) => STORES.slice(i + 1).map((b) => {
  const parts = ROWS.map((r) => { const pa = r.p[a.key] ?? Infinity, pb = r.p[b.key] ?? Infinity; return pa <= pb ? { r, s: a, v: pa } : { r, s: b, v: pb }; });
  return { a, b, total: parts.reduce((s, x) => s + (Number.isFinite(x.v) ? x.v * x.r.qty : 0), 0), missing: parts.filter((x) => !Number.isFinite(x.v)).length, parts };
})).sort((x, y) => x.missing - y.missing || x.total - y.total);
const split = pairs[0];
const best = ranked[0], worst = ranked[ranked.length - 1];

function Controls() {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <button type="button" className="inline-flex items-center gap-1 rounded-full border border-royal/15 bg-royal/[0.05] px-3 py-1.5 text-[14px] font-bold text-navy">
        <svg viewBox="0 0 24 24" className="h-4 w-4 text-gold" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10zM12 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4z" /></svg>
        נס ציונה
        <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="m6 9 6 6 6-6" /></svg>
      </button>
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-royal/[0.06] p-1">
        <span className="rounded-lg bg-white px-3 py-1.5 text-[13px] font-bold text-navy shadow-sm">בסניף</span>
        <span className="rounded-lg px-3 py-1.5 text-[13px] font-bold text-royal">אונליין</span>
      </div>
    </div>
  );
}

function Dot({ c }: { c: string }) { return <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: c }} />; }

function Matrix() {
  return (
    <div className="overflow-x-auto rounded-[var(--radius-card)] border border-royal/10 bg-white">
      <table className="w-full text-[13px]">
        <thead>
          <tr className="bg-royal/[0.05] text-navy">
            <th className="px-2 py-2 text-right font-extrabold">מוצר</th>
            {ranked.map((s) => <th key={s.key} className="px-1.5 py-2 text-center font-extrabold"><span className="flex items-center justify-center gap-1"><Dot c={s.color} />{s.chain}</span></th>)}
          </tr>
        </thead>
        <tbody>
          {ROWS.map((r) => {
            const min = cheapestIn(r);
            return (
              <tr key={r.name} className="border-t border-line">
                <td className="px-2 py-1.5 text-ink">{r.name}{r.qty > 1 ? <span className="text-muted"> ×{r.qty}</span> : ""}{r.unit ? <span className="text-muted"> · ל{r.unit}</span> : ""}</td>
                {ranked.map((s) => {
                  const v = r.p[s.key];
                  return <td key={s.key} className={`tabular px-1.5 py-1.5 text-center ${v == null ? "text-faint" : v === min ? "font-extrabold text-up" : "text-ink"}`}>{v == null ? "חסר" : v.toFixed(2)}</td>;
                })}
              </tr>
            );
          })}
          <tr className="border-t-2 border-royal/20 bg-gold-soft/50">
            <td className="px-2 py-2 font-extrabold text-navy">סה״כ</td>
            {ranked.map((s) => <td key={s.key} className={`tabular px-1.5 py-2 text-center font-black ${s.key === best.key ? "text-up" : "text-navy"}`}>{s.total.toFixed(2)}{s.missing.length > 0 && <span className="block text-[10px] font-semibold text-muted">כולל השלמה</span>}</td>)}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function SplitCard() {
  const saving = best.total - split.total;
  return (
    <section className="rounded-[var(--radius-card)] border border-gold/60 bg-gold-soft/40 p-3">
      <p className="text-[13px] font-bold text-gold-deep">פיצול לשני סופרים</p>
      <p className="mt-0.5 text-[17px] font-black text-navy">{split.a.chain} + {split.b.chain}: {ils(split.total)}</p>
      <p className="text-[13px] text-ink/80">{saving > 0.005 ? `חוסך עוד ${ils(saving)} מול קנייה רק ב${best.chain}` : "לא זול יותר מסופר אחד"}{split.missing === 0 ? " · כל המוצרים נמצאים" : ""}</p>
      <div className="mt-2 grid grid-cols-2 gap-2 text-[12.5px]">
        {[split.a, split.b].map((s) => (
          <div key={s.key} className="rounded-xl bg-white p-2">
            <p className="mb-1 flex items-center gap-1 font-extrabold text-navy"><Dot c={s.color} />{s.chain}</p>
            <ul className="space-y-0.5 text-ink/85">{split.parts.filter((x) => x.s.key === s.key).map((x) => <li key={x.r.name} className="truncate">{x.r.name}</li>)}</ul>
          </div>
        ))}
      </div>
    </section>
  );
}

function Note() {
  return <p className="mt-3 rounded-xl bg-gold-soft/60 px-3 py-2 text-[11.5px] leading-relaxed text-ink/80">מחירים מקבצי המחירים הרשמיים של הרשתות (חוק שקיפות המחירים). בגרסה הסופית: כולל מבצעים לכלל הלקוחות, בלי מבצעי מועדון. בהדמיה: מחירים רגילים של היום, בלי מבצעים. ירקות ופירות — מחיר לק״ג. מוצר שחסר בסופר נספר במחיר הזול שלו בסופר אחר.</p>;
}

/* דוגמא 1: כרטיס המנצח, דירוג, פיצול, ופירוט בלחיצה */
function V1() {
  const [open, setOpen] = useState(true);
  return (
    <div>
      <Controls />
      <section className="relative isolate overflow-hidden rounded-[var(--radius-card)] bg-gradient-to-br from-navy via-royal to-royal-2 p-4 text-white shadow-[0_18px_40px_-20px_rgba(19,48,110,0.8)]">
        <div className="maccabi-stripes absolute inset-0 -z-10 opacity-50" />
        <p className="text-[13px] font-semibold text-white/75">הכי זול לרשימה שלך ({ROWS.length} מוצרים)</p>
        <p className="mt-1 flex items-center gap-2 text-[24px] font-black leading-tight"><Dot c={best.color} />{best.chain} <span className="text-[14px] font-semibold text-white/75">{best.branch}</span></p>
        <p className="tabular mt-1 text-[34px] font-black leading-none text-gold">{ils(best.total)}</p>
        <p className="mt-1.5 text-[13px] text-white/85">חוסך {ils(worst.total - best.total)} מול {worst.chain}{best.missing.length ? ` · חסר: ${best.missing.join(", ")}` : " · כל המוצרים נמצאים"}</p>
      </section>
      <h2 className="mb-2 mt-5 text-[18px] font-extrabold text-navy">כל הסופרים</h2>
      <ol className="space-y-2">
        {ranked.map((s, i) => (
          <li key={s.key} className="flex items-center gap-3 rounded-[var(--radius-card)] border border-royal/10 bg-white px-3 py-2.5">
            <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-[15px] font-black ${i === 0 ? "bg-gold text-navy" : "bg-royal/[0.07] text-royal"}`}>{i + 1}</span>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 text-[16px] font-extrabold text-ink"><Dot c={s.color} />{s.chain} <span className="text-[12px] font-semibold text-muted">{s.branch}</span></p>
              <p className={`text-[12px] ${s.missing.length ? "text-down" : "text-up"}`}>{s.missing.length ? `חסר: ${s.missing.join(", ")} · כולל השלמה בסופר אחר` : "כל המוצרים נמצאים"}</p>
            </div>
            <div className="text-left">
              <p className="tabular text-[17px] font-black text-navy">{ils(s.total)}</p>
              {i > 0 && <p className="tabular text-[11.5px] text-down">+{ils(s.total - best.total)}</p>}
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-4"><SplitCard /></div>
      <button type="button" onClick={() => setOpen((o) => !o)} className="mb-2 mt-5 flex w-full items-center justify-between text-[18px] font-extrabold text-navy">מחיר כל מוצר <span className="text-[13px] font-bold text-royal">{open ? "הסתרה ▲" : "הצגה ▼"}</span></button>
      {open && <Matrix />}
      <Note />
    </div>
  );
}

/* דוגמא 2: טבלה קודם — מוצרים × סופרים, סה״כ בשורה התחתונה, ואז פיצול */
function V2() {
  return (
    <div>
      <Controls />
      <div className="mb-2 grid grid-cols-3 gap-2">
        {ranked.map((s, i) => (
          <div key={s.key} className={`rounded-2xl p-2.5 text-center ${i === 0 ? "bg-gradient-to-br from-navy to-royal text-white" : "border border-royal/10 bg-white text-navy"}`}>
            <p className="flex items-center justify-center gap-1 text-[13px] font-extrabold"><Dot c={s.color} />{s.chain}</p>
            <p className={`tabular mt-0.5 text-[18px] font-black ${i === 0 ? "text-gold" : ""}`}>{ils(s.total)}</p>
            <p className={`text-[11px] ${i === 0 ? "text-white/80" : s.missing.length ? "text-down" : "text-muted"}`}>{i === 0 ? "הכי זול" : `+${ils(s.total - best.total)}${s.missing.length ? ` · חסר ${s.missing.length}` : ""}`}</p>
          </div>
        ))}
      </div>
      <Matrix />
      <div className="mt-4"><SplitCard /></div>
      <Note />
    </div>
  );
}

/* דוגמא 3: גרף עמודות אופקי של מחיר הסל, ואז פיצול ופירוט */
function V3() {
  const max = Math.max(...ranked.map((s) => s.total));
  return (
    <div>
      <Controls />
      <section className="rounded-[var(--radius-card)] border border-royal/10 bg-white p-3">
        <p className="mb-2 text-[13px] font-bold text-muted">מחיר הסל שלך ({ROWS.length} מוצרים)</p>
        <div className="space-y-2.5">
          {ranked.map((s, i) => (
            <div key={s.key}>
              <div className="mb-1 flex items-baseline justify-between">
                <span className="flex items-center gap-1.5 text-[15px] font-extrabold text-ink"><Dot c={s.color} />{s.chain}{i === 0 && <span className="rounded-full bg-gold px-2 text-[11px] font-black text-navy">הכי זול</span>}</span>
                <span className="tabular text-[16px] font-black text-navy">{ils(s.total)}</span>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-royal/[0.07]"><div className="h-full rounded-full" style={{ width: `${(s.total / max) * 100}%`, background: i === 0 ? "linear-gradient(90deg,#1f9a63,#41c48a)" : s.color + "cc" }} /></div>
              {s.missing.length > 0 && <p className="mt-0.5 text-[11.5px] text-down">חסר: {s.missing.join(", ")} · כולל השלמה בסופר אחר</p>}
            </div>
          ))}
        </div>
        <p className="mt-3 rounded-xl bg-up/10 px-3 py-2 text-[13.5px] font-bold text-up">חיסכון של {ils(worst.total - best.total)} אם קונים ב{best.chain} במקום ב{worst.chain}</p>
      </section>
      <div className="mt-4"><SplitCard /></div>
      <h2 className="mb-2 mt-5 text-[18px] font-extrabold text-navy">מחיר כל מוצר</h2>
      <Matrix />
      <Note />
    </div>
  );
}

export default function Page() {
  const [v, setV] = useState(1);
  useEffect(() => { const n = Number(new URLSearchParams(location.search).get("v")); if (n >= 1 && n <= 3) setV(n); }, []);
  return (
    <SubPage title="קניות" subtitle="איפה הכי זול? — הדמיה" compact>
      {v === 1 ? <V1 /> : v === 2 ? <V2 /> : <V3 />}
    </SubPage>
  );
}
