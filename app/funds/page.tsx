import type { Metadata } from "next";
import { pageOpenGraph } from "@/lib/share";
import { SubPage } from "@/components/subpage";
import { FundsExplorer } from "@/components/funds";
import { periodLabel } from "@/lib/format";
import { getFunds, LEADING, type FundsData } from "@/lib/funds";
import { validateFunds } from "@/lib/funds-validate";

export const metadata: Metadata = {
  title: "קרנות השתלמות",
  description: "קרנות השתלמות: חיפוש לפי חברה ומסלול, סיכום תשואות ודירוג מול מסלולים דומים — לפי נתוני גמל-נט של משרד האוצר.",
  alternates: { canonical: "/funds" },
  openGraph: pageOpenGraph("קרנות השתלמות", "/funds"),
};

// הנתונים מתעדכנים פעם בחודש — בדיקה כל 6 שעות מספיקה
export const revalidate = 21600;

export default async function Page() {
  // אימות ראשון — בשרת, לפני שהדף נשמר
  const check = validateFunds(await getFunds());
  if (check.issues.length) console.warn(`[funds] ${check.ok ? "הערות" : "נדחה"}: ${check.issues.join("; ")}`);
  let data: FundsData;
  if (check.ok && check.data) data = check.data;
  else if (process.env.NEXT_PHASE === "phase-production-build") data = { period: "", months: [], funds: [], ok: false };
  // ברענון: שגיאה כאן משאירה את הגרסה התקינה האחרונה של הדף (לא מחליפים נתונים טובים בשגיאה)
  else throw new Error(`[funds] הנתונים לא עברו אימות: ${check.issues.join("; ")}`);

  return (
    <SubPage title="קרנות השתלמות" subtitle={`קרנות השתלמות · תשואות ודירוג מול מסלולים דומים${data.period ? ` · ${periodLabel(data.period)}` : ""}`} compact>
      <FundsExplorer data={data} leading={LEADING} />
    </SubPage>
  );
}
