import type { Metadata } from "next";
import { pageOpenGraph } from "@/lib/share";
import { SubPage } from "@/components/subpage";
import { LoanCalc } from "@/components/calculators";

export const metadata: Metadata = {
  title: "מחשבון הלוואה",
  description: "מחשבון הלוואה: החזר חודשי, סך הריבית ולוח סילוקין לפי שפיצר או קרן שווה.",
  alternates: { canonical: "/loan-calculator" },
  openGraph: pageOpenGraph("מחשבון הלוואה", "/loan-calculator"),
};

export default function Page() {
  return (
    <SubPage title="מחשבון הלוואה" subtitle="החזר חודשי וריבית · שפיצר או קרן שווה" compact>
      <LoanCalc />
    </SubPage>
  );
}
