import type { Metadata } from "next";
import { pageOpenGraph } from "@/lib/share";
import { SubPage } from "@/components/subpage";
import { SalaryCalc } from "@/components/calculators";

export const metadata: Metadata = {
  title: "מחשבון ברוטו נטו",
  description: "מחשבון שכר ברוטו לנטו 2026: מס הכנסה לפי המדרגות המעודכנות, נקודות זיכוי, ביטוח לאומי, מס בריאות, פנסיה וקרן השתלמות.",
  alternates: { canonical: "/salary-calculator" },
  openGraph: pageOpenGraph("מחשבון ברוטו נטו", "/salary-calculator"),
};

export default function Page() {
  return (
    <SubPage title="מחשבון ברוטו נטו" subtitle="מחשבון ברוטו לנטו 2026 · מדרגות מס, ביטוח לאומי ופנסיה" compact>
      <SalaryCalc />
    </SubPage>
  );
}
