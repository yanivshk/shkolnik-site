import type { Metadata } from "next";
import { pageOpenGraph } from "@/lib/share";
import { SubPage } from "@/components/subpage";
import { Galgal } from "@/components/galgal";

export const metadata: Metadata = {
  title: "גאלגאל",
  description: "משחק יריות מקורי בסגנון ארקייד של שנות ה-80: להקות חייזרים נכנסות במסלולים מתעקלים, נעמדות במערך וצוללות לעבר התותח. שלבי בונוס ושיא אתר.",
  alternates: { canonical: "/galgal" },
  openGraph: pageOpenGraph("גאלגאל", "/galgal"),
};

export default function Page() {
  return (
    <SubPage title="גאלגאל" subtitle="משחק יריות מקורי · להקות צוללות, מפקדים ושלבי בונוס" compact>
      <Galgal />
    </SubPage>
  );
}
