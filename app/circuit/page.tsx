import type { Metadata } from "next";
import { pageOpenGraph } from "@/lib/share";
import { SubPage } from "@/components/subpage";
import { Circuit } from "@/components/circuit";

export const metadata: Metadata = {
  title: "אליפות המסלול",
  description: "משחק מירוץ מקורי במבט מלמעלה: 3 הקפות מול 3 מתחרים, החלקות בסיבובים ואליפות של 4 מסלולים. שיא אתר.",
  alternates: { canonical: "/circuit" },
  openGraph: pageOpenGraph("אליפות המסלול", "/circuit"),
};

export default function Page() {
  return (
    <SubPage title="אליפות המסלול" subtitle="משחק מירוץ מקורי · 3 הקפות מול 3 מתחרים" compact>
      <Circuit />
    </SubPage>
  );
}
