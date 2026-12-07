import type { Metadata } from "next";
import { pageOpenGraph } from "@/lib/share";
import { SubPage } from "@/components/subpage";
import { RainPage } from "@/components/rain/rain-page";

export const metadata: Metadata = {
  title: "גשם גשם מטפטף",
  description: "מכ״ם גשם של השירות המטאורולוגי עם תחזית לשעה הקרובה, תחזית משקעים לפי יישוב מחמישה מודלים, ותחנות מדידה בזמן אמת.",
  alternates: { canonical: "/rain" },
  openGraph: pageOpenGraph("גשם גשם מטפטף", "/rain"),
};

export default function Page() {
  return (
    <SubPage title="גשם גשם מטפטף" subtitle="מכ״ם, תחזית לשעה הקרובה, 5 מודלים ותחנות מדידה — בזמן אמת" compact>
      <RainPage />
    </SubPage>
  );
}
