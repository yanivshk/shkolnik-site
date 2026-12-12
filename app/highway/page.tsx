import type { Metadata } from "next";
import { pageOpenGraph } from "@/lib/share";
import { SubPage } from "@/components/subpage";
import { Highway } from "@/components/highway";

export const metadata: Metadata = {
  title: "כביש מהיר",
  description: "משחק נהיגה מקורי במבט מלמעלה: עוקפים מכוניות בכביש מהיר, אוספים מטבעות, ממלאים ניטרו ועוברים בין אזורים. שיא אתר.",
  alternates: { canonical: "/highway" },
  openGraph: pageOpenGraph("כביש מהיר", "/highway"),
};

export default function Page() {
  return (
    <SubPage title="כביש מהיר" subtitle="משחק נהיגה מקורי · עקיפות, מטבעות וניטרו" compact>
      <Highway />
    </SubPage>
  );
}
