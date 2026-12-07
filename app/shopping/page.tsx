import type { Metadata } from "next";
import { pageOpenGraph } from "@/lib/share";
import { SubPage } from "@/components/subpage";
import { ShoppingList } from "@/components/shopping-list";

export const metadata: Metadata = {
  title: "קניות",
  description: "רשימת קניות אישית: הוספה מהירה, סימון מה שנקנה, כמויות ושליחת הרשימה בוואטסאפ.",
  alternates: { canonical: "/shopping" },
  openGraph: pageOpenGraph("קניות", "/shopping"),
};

export default function Page() {
  return (
    <SubPage title="קניות" subtitle="רשימת קניות אישית — נשמרת במכשיר שלך" compact>
      <ShoppingList />
    </SubPage>
  );
}
