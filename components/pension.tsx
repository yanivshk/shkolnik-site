"use client";

import { useEffect, useState } from "react";
import type { FundsData } from "@/lib/funds";
import { FundsExplorer, type Labels } from "@/components/funds";

/**
 * דף הפנסיה: קרנות פנסיה (מקיפה / כללית) וביטוח מנהלים באותו דף — שני מוצרי חיסכון לפרישה שמשווים ביחד.
 * המעבר בין המוצרים נשמר בכתובת (?type=insurance) יחד עם המסלול שנבחר.
 */

type Product = "pension" | "insurance";

const PRODUCTS: { key: Product; label: string; sub: string; icon: string; about: string; labels: Labels }[] = [
  {
    key: "pension",
    label: "קרנות פנסיה",
    sub: "מקיפה וכללית",
    icon: "M12 3 3 8v2h18V8zM5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 21h18",
    about: "פנסיה מקיפה היא הקרן העיקרית (חיסכון + ביטוח שארים ונכות); פנסיה כללית (משלימה) מיועדת להפקדות שמעל תקרת המקיפה.",
    labels: { search: "חיפוש קרן פנסיה", placeholder: "חברה, מסלול או מס׳ קופה — למשל: מגדל מניות", noun: "מסלולי פנסיה", idLabel: "מס׳ קופה", segmentsLabel: "סוג הקרן" },
  },
  {
    key: "insurance",
    label: "ביטוח מנהלים",
    sub: "פוליסות חיסכון",
    icon: "M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6zM9 12l2 2 4-4",
    about: "פוליסות ביטוח מנהלים לפי תקופת ההנפקה. פוליסות מ-2004 הן הנפוצות כיום; לפוליסות ישנות יותר יש מסלולים ותנאים אחרים.",
    labels: { search: "חיפוש מסלול ביטוח מנהלים", placeholder: "חברה, מסלול או מס׳ קופה — למשל: הראל כללי", noun: "מסלולי ביטוח מנהלים", idLabel: "מס׳ קופה", segmentsLabel: "תקופת הפוליסה" },
  },
];

export function PensionExplorer({ pension, insurance }: { pension: FundsData; insurance: FundsData }) {
  const [product, setProduct] = useState<Product>("pension");
  useEffect(() => {
    if (new URLSearchParams(location.search).get("type") === "insurance") setProduct("insurance");
  }, []);
  const switchTo = (p: Product) => {
    setProduct(p);
    try { history.replaceState(null, "", p === "insurance" ? "?type=insurance" : location.pathname); } catch { /* ignore */ }
  };
  const cur = PRODUCTS.find((p) => p.key === product)!;

  return (
    <div>
      {/* בחירת מוצר */}
      <div role="tablist" aria-label="סוג המוצר" className="mb-3 grid grid-cols-2 gap-2">
        {PRODUCTS.map((p) => {
          const on = p.key === product;
          return (
            <button
              key={p.key}
              role="tab"
              type="button"
              aria-selected={on}
              onClick={() => switchTo(p.key)}
              className={`relative isolate flex items-center gap-2.5 overflow-hidden rounded-2xl px-3 py-3 text-right transition-all ${on ? "bg-gradient-to-br from-navy via-royal to-royal-2 text-white shadow-[0_14px_30px_-16px_rgba(19,48,110,0.9)]" : "border border-royal/12 bg-white text-navy shadow-[0_10px_26px_-22px_rgba(19,48,110,.5)]"}`}
            >
              {on && <span className="maccabi-stripes absolute inset-0 -z-10 opacity-50" />}
              <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${on ? "bg-white/15" : "bg-royal/[0.07]"}`}>
                <svg viewBox="0 0 24 24" className={`h-6 w-6 ${on ? "text-gold" : "text-royal"}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={p.icon} /></svg>
              </span>
              <span className="min-w-0">
                <span className="block text-[16px] font-extrabold leading-tight">{p.label}</span>
                <span className={`block text-[12px] font-semibold ${on ? "text-white/75" : "text-muted"}`}>{p.sub}</span>
              </span>
            </button>
          );
        })}
      </div>
      <p className="mb-3 px-1 text-[12.5px] leading-relaxed text-muted">{cur.about}</p>

      <FundsExplorer key={product} data={product === "pension" ? pension : insurance} labels={cur.labels} query={product === "insurance" ? "type=insurance" : ""} />
    </div>
  );
}
