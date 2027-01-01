import type { Metadata } from "next";
import { pageOpenGraph } from "@/lib/share";
import { SubPage } from "@/components/subpage";
import { NeonStorm } from "@/components/neon-storm";

export const metadata: Metadata = {
  title: "סערת ניאון",
  description: "משחק יריות מקורי בגלילה אנכית מעל עיר ניאון לילית: גלים של אויבים, שדרוגי נשק, לייזר, מגן ובוס בכל שלב שלישי. שיא אתר.",
  alternates: { canonical: "/neon-storm" },
  openGraph: pageOpenGraph("סערת ניאון", "/neon-storm"),
};

export default function Page() {
  return (
    <SubPage title="סערת ניאון" subtitle="משחק יריות מקורי · גלים, שדרוגים ובוסים" compact>
      <NeonStorm />
    </SubPage>
  );
}
