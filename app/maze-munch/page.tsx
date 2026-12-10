import type { Metadata } from "next";
import { pageOpenGraph } from "@/lib/share";
import { SubPage } from "@/components/subpage";
import { MazeMunch } from "@/components/maze-munch";

export const metadata: Metadata = {
  title: "Paci",
  description: "משחק מבוך מקורי: אוספים נקודות, בורחים מהכוכבים, ואבן זהב הופכת אותם לפגיעים. שליטה בהחלקה, בכפתורים או בחיצים.",
  alternates: { canonical: "/maze-munch" },
  openGraph: pageOpenGraph("Paci", "/maze-munch"),
};

export default function Page() {
  return (
    <SubPage title="Paci" subtitle="משחק מבוך מקורי · אספו נקודות, ברחו מהכוכבים" compact>
      <MazeMunch />
    </SubPage>
  );
}
