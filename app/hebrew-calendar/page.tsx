import type { Metadata } from "next";
import { pageOpenGraph } from "@/lib/share";
import { SubPage } from "@/components/subpage";
import { HebrewToday } from "@/components/hebrew-today";

export const metadata: Metadata = {
  title: "לוח שנה עברי",
  description: "לוח שנה עברי-לועזי חי ומעודכן: חגים, זמני שבת ופרשת השבוע.",
  alternates: { canonical: "/hebrew-calendar" },
  openGraph: pageOpenGraph("לוח שנה עברי", "/hebrew-calendar"),
};

const SOURCE = "https://calendar.2net.co.il/";

/**
 * עד 12.2026 הלוח של 2net הוטמע כאן (iframe). האתר שלהם חוסם עכשיו הטמעה (X-Frame-Options: SAMEORIGIN),
 * ולכן — כרטיס זמני: התאריך העברי של היום וכפתור ללוח המלא באתר שלהם.
 */
export default function Page() {
  return (
    <SubPage title="לוח שנה עברי" subtitle="לוח עברי-לועזי חי — חגים, זמני שבת ופרשה" eyebrow="Hebrew Calendar">
      <HebrewToday source={SOURCE} />
    </SubPage>
  );
}
