import type { Metadata } from "next";
import { pageOpenGraph } from "@/lib/share";
import { SubPage } from "@/components/subpage";
import { AlertsPage } from "@/components/alerts/alerts-page";

export const metadata: Metadata = {
  title: "התרעות פיקוד העורף",
  description: "התרעות פיקוד העורף בזמן אמת: מצב נוכחי, מפת אזורי התרעה, שעות מדויקות ודיווחים על ירי, נפילות ויירוטים. מתעדכן כל 5 שניות.",
  alternates: { canonical: "/alerts" },
  openGraph: pageOpenGraph("התרעות פיקוד העורף", "/alerts"),
};

export default function Page() {
  return (
    <SubPage title="התרעות פיקוד העורף" subtitle="מצב נוכחי, מפה, שעות מדויקות ודיווחים — מתעדכן כל 5 שניות" compact>
      <AlertsPage />
    </SubPage>
  );
}
