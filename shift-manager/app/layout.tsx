import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import "./globals.css";

export const metadata: Metadata = {
  title: "ניהול משמרות",
  description: "סידור עבודה שבועי וחודשי",
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: "#09090b", viewportFit: "cover" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="he" dir="rtl">
      <body>
        {children}
        <Toaster theme="dark" dir="rtl" position="bottom-center" richColors style={{ fontFamily: "inherit" }} />
      </body>
    </html>
  );
}
