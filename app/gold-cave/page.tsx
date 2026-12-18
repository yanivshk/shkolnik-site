import type { Metadata } from "next";
import { pageOpenGraph } from "@/lib/share";
import { SubPage } from "@/components/subpage";
import { GoldCave } from "@/components/gold-cave";

export const metadata: Metadata = {
  title: "מערת הזהב",
  description: "משחק הרפתקאות מקורי: חוקרים 12 חדרים במערה, אוספים מפתחות ופותחים דלתות, מטפסים בסולמות ובחבלים, מתחמקים מלייזרים ולבה ומחפשים את גביע הזהב.",
  alternates: { canonical: "/gold-cave" },
  openGraph: pageOpenGraph("מערת הזהב", "/gold-cave"),
};

export default function Page() {
  return (
    <SubPage title="מערת הזהב" subtitle="משחק הרפתקאות מקורי · מפתחות, דלתות וגביע הזהב" compact>
      <GoldCave />
    </SubPage>
  );
}
