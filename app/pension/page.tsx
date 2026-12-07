import type { Metadata } from "next";
import { pageOpenGraph } from "@/lib/share";
import { SubPage } from "@/components/subpage";
import { PensionExplorer } from "@/components/pension";
import { periodLabel } from "@/lib/format";
import { getSavings, type FundsData, type Kind } from "@/lib/funds";
import { validateFunds } from "@/lib/funds-validate";

export const metadata: Metadata = {
  title: "פנסיה - ביטוח מנהלים",
  description: "קרנות פנסיה וביטוח מנהלים: תשואות כל החברות והמסלולים, ודירוג מול מסלולים דומים — לפי נתוני פנסיה-נט וביטוח-נט של משרד האוצר.",
  alternates: { canonical: "/pension" },
  openGraph: pageOpenGraph("פנסיה - ביטוח מנהלים", "/pension"),
};

// הנתונים מתעדכנים פעם בחודש — בדיקה כל 6 שעות מספיקה
export const revalidate = 21600;

/** אימות ראשון — בשרת, לפני שהדף נשמר. ברענון: שגיאה משאירה את הגרסה התקינה האחרונה של הדף */
async function load(kind: Kind): Promise<FundsData> {
  const check = validateFunds(await getSavings(kind));
  if (check.issues.length) console.warn(`[${kind}] ${check.ok ? "הערות" : "נדחה"}: ${check.issues.join("; ")}`);
  if (check.ok && check.data) return check.data;
  if (process.env.NEXT_PHASE === "phase-production-build") return { kind, period: "", months: [], funds: [], ok: false };
  throw new Error(`[${kind}] הנתונים לא עברו אימות: ${check.issues.join("; ")}`);
}

export default async function Page() {
  const [pension, insurance] = await Promise.all([load("pension"), load("insurance")]);
  const period = pension.period || insurance.period;
  return (
    <SubPage title="פנסיה - ביטוח מנהלים" subtitle={`קרנות פנסיה וביטוח מנהלים · תשואות ודירוג${period ? ` · ${periodLabel(period)}` : ""}`} compact>
      <PensionExplorer pension={pension} insurance={insurance} />
    </SubPage>
  );
}
