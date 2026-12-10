import type { Metadata } from "next";
import { pageOpenGraph } from "@/lib/share";
import { SubPage } from "@/components/subpage";
import { SpaceInvasion } from "@/components/space-invasion";

export const metadata: Metadata = {
  title: "פלישת חלל",
  description: "משחק יריות מקורי בסגנון ארקייד של שנות ה-80: עוצרים את שורות החייזרים לפני שהם נוחתים. שליטה בקוביית מגע או במקלדת.",
  alternates: { canonical: "/space-invasion" },
  openGraph: pageOpenGraph("פלישת חלל", "/space-invasion"),
};

export default function Page() {
  return (
    <SubPage title="פלישת חלל" subtitle="משחק יריות מקורי · עצרו את החייזרים לפני שהם נוחתים" compact>
      <SpaceInvasion />
    </SubPage>
  );
}
