import type { Metadata } from "next";
import { SubPage } from "@/components/subpage";
import { FundsExplorer } from "@/components/funds";
import { periodLabel } from "@/lib/format";
import { getFunds, LEADING } from "@/lib/funds";

export const metadata: Metadata = {
  title: "קרנות ותשואות",
  description: "קרנות השתלמות: חיפוש לפי חברה ומסלול, סיכום תשואות ודירוג מול מסלולים דומים — לפי נתוני גמל-נט של משרד האוצר.",
  alternates: { canonical: "/funds" },
};

// הנתונים מתעדכנים פעם בחודש — רענון כל 6 שעות מספיק
export const revalidate = 21600;

export default async function Page() {
  const data = await getFunds();
  return (
    <SubPage title="קרנות ותשואות" subtitle={`קרנות השתלמות · תשואות ודירוג מול מסלולים דומים${data.period ? ` · ${periodLabel(data.period)}` : ""}`} compact>
      <FundsExplorer data={data} leading={LEADING} />
    </SubPage>
  );
}
