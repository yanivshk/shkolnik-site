import type { Metadata } from "next";
import { pageOpenGraph } from "@/lib/share";
import { SubPage } from "@/components/subpage";
import { SalaryCalc } from "@/components/calculators";

export const metadata: Metadata = {
  title: "מחשבון מברוטו לנטו",
  description: "מחשבון שכר ברוטו לנטו 2026: מס הכנסה לפי המדרגות המעודכנות, נקודות זיכוי, הטבות לחיילים משוחררים וללוחמים במילואים, ביטוח לאומי, מס בריאות, פנסיה וקרן השתלמות.",
  alternates: { canonical: "/salary-calculator" },
  openGraph: pageOpenGraph("מחשבון מברוטו לנטו", "/salary-calculator"),
};

export default function Page() {
  return (
    <SubPage title="מחשבון מברוטו לנטו" subtitle="מחשבון ברוטו לנטו 2026 · מדרגות מס, ביטוח לאומי ופנסיה" compact>
      <SalaryCalc />
    </SubPage>
  );
}
