import type { Metadata } from "next";
import { pageOpenGraph } from "@/lib/share";
import { SubPage } from "@/components/subpage";
import { MazeMunch } from "@/components/maze-munch";

export const metadata: Metadata = {
  title: "מבוך הזלילה",
  description: "משחק מבוך מקורי: אוספים נקודות, בורחים מהכוכבים, ואבן זהב הופכת אותם לפגיעים. שליטה בהחלקה, בכפתורים או בחיצים.",
  alternates: { canonical: "/maze-munch" },
  openGraph: pageOpenGraph("מבוך הזלילה", "/maze-munch"),
};

export default function Page() {
  return (
    <SubPage title="מבוך הזלילה" subtitle="משחק מבוך מקורי · אספו נקודות, ברחו מהכוכבים" compact>
      <MazeMunch />
    </SubPage>
  );
}
