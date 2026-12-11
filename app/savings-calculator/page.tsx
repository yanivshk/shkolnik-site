import type { Metadata } from "next";
import { pageOpenGraph } from "@/lib/share";
import { SubPage } from "@/components/subpage";
import { SavingsCalc } from "@/components/calculators";

export const metadata: Metadata = {
  title: "מחשבון חיסכון",
  description: "מחשבון חיסכון: הפקדה חודשית, סכום התחלתי, תשואה שנתית ודמי ניהול — כמה תצבור לאורך השנים.",
  alternates: { canonical: "/savings-calculator" },
  openGraph: pageOpenGraph("מחשבון חיסכון", "/savings-calculator"),
};

export default function Page() {
  return (
    <SubPage title="מחשבון חיסכון" subtitle="כמה יצטבר לך · ריבית דריבית, דמי ניהול ותשואה" compact>
      <SavingsCalc />
    </SubPage>
  );
}
