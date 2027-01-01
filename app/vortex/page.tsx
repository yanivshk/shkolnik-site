import type { Metadata } from "next";
import { pageOpenGraph } from "@/lib/share";
import { SubPage } from "@/components/subpage";
import { Vortex } from "@/components/vortex";

export const metadata: Metadata = {
  title: "מערבולת",
  description: "משחק יריות מקורי במנהרה הולוגרפית תלת-ממדית: מסתובבים על שפת המנהרה ויורים פנימה אל הליבה. שיא אתר.",
  alternates: { canonical: "/vortex" },
  openGraph: pageOpenGraph("מערבולת", "/vortex"),
};

export default function Page() {
  return (
    <SubPage title="מערבולת" subtitle="משחק יריות מקורי · מנהרה הולוגרפית" compact>
      <Vortex />
    </SubPage>
  );
}
