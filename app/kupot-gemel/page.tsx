import type { Metadata } from "next";
import { pageOpenGraph } from "@/lib/share";
import { SubPage } from "@/components/subpage";
import { FundsExplorer, type Labels } from "@/components/funds";
import { periodLabel } from "@/lib/format";
import { getSavings, type FundsData } from "@/lib/funds";
import { validateFunds } from "@/lib/funds-validate";

export const metadata: Metadata = {
  title: "קופות גמל",
  description: "קופות גמל מכל הסוגים — תגמולים ופיצויים, גמל להשקעה, חיסכון לכל ילד ומרכזית לפיצויים: תשואות, דמי ניהול ודירוג מול מסלולים דומים, לפי נתוני גמל-נט של משרד האוצר.",
  alternates: { canonical: "/kupot-gemel" },
  openGraph: pageOpenGraph("קופות גמל", "/kupot-gemel"),
};

// הנתונים מתעדכנים פעם בחודש — בדיקה כל 6 שעות מספיקה
export const revalidate = 21600;

const LABELS: Labels = { search: "חיפוש קופת גמל", placeholder: "חברה, מסלול או מס׳ קופה — למשל: מיטב מניות", noun: "מסלולי קופות גמל", idLabel: "מס׳ קופה", segmentsLabel: "סוג הקופה" };

export default async function Page() {
  // אימות ראשון — בשרת, לפני שהדף נשמר
  const check = validateFunds(await getSavings("kupot"));
  if (check.issues.length) console.warn(`[kupot] ${check.ok ? "הערות" : "נדחה"}: ${check.issues.join("; ")}`);
  let data: FundsData;
  if (check.ok && check.data) data = check.data;
  else if (process.env.NEXT_PHASE === "phase-production-build") data = { kind: "kupot", period: "", months: [], funds: [], ok: false };
  // ברענון: שגיאה כאן משאירה את הגרסה התקינה האחרונה של הדף
  else throw new Error(`[kupot] הנתונים לא עברו אימות: ${check.issues.join("; ")}`);

  return (
    <SubPage title="קופות גמל" subtitle={`כל סוגי קופות הגמל · תשואות ודירוג מול מסלולים דומים${data.period ? ` · ${periodLabel(data.period)}` : ""}`} compact>
      <details className="mb-3 rounded-xl border border-royal/10 bg-white px-3 py-2 text-[12.5px] leading-relaxed text-muted">
        <summary className="cursor-pointer text-[13px] font-bold text-navy">מה ההבדל בין סוגי קופות הגמל?</summary>
        <ul className="mt-1.5 space-y-1">
          <li><b className="text-ink">תגמולים ופיצויים</b> — קופת הגמל הקלאסית לחיסכון לפרישה (הפקדות עובד ומעסיק), כולל מסלולי גיל.</li>
          <li><b className="text-ink">גמל להשקעה</b> — חיסכון גמיש שאפשר למשוך בכל עת (עם מס רווחי הון), או כקצבה פטורה ממס בגיל פרישה.</li>
          <li><b className="text-ink">חיסכון לכל ילד</b> — החיסכון שהמדינה מפקידה לכל ילד, לפי רמת סיכון.</li>
          <li><b className="text-ink">מרכזית לפיצויים</b> — קופות של מעסיקים לכספי פיצויים (סגורות להפקדות חדשות).</li>
          <li><b className="text-ink">מטרה אחרת</b> — קופות ייעודיות (למשל חופשה והבראה).</li>
        </ul>
      </details>
      <FundsExplorer data={data} labels={LABELS} />
    </SubPage>
  );
}
