import type { NextConfig } from "next";

const isPublic = process.env.SITE_PUBLIC === "true";

const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https://upload.wikimedia.org https://a.espncdn.com https://tilecache.rainviewer.com https://server.arcgisonline.com",
  "font-src 'self' data:",
  "connect-src 'self' https://api.open-meteo.com",
  "frame-src https://calendar.2net.co.il",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  "upgrade-insecure-requests",
].join("; ");

/**
 * מדיניות מחמירה במצב "דיווח בלבד" — לא חוסמת דבר, רק מדווחת ל-/api/csp-report על מה שהייתה חוסמת.
 * בודקת לפני אכיפה: חסימת מטפלי אירועים מוטמעים (onclick= וכד') ותגיות <style> מוזרקות.
 * (upgrade-insecure-requests לא נכלל — הוא לא פעיל במצב דיווח ורק מוסיף אזהרה בקונסול.)
 */
const cspReportOnly = [
  ...csp.split("; ").filter((d) => d !== "upgrade-insecure-requests"),
  "script-src-attr 'none'",
  "style-src-elem 'self'",
  "style-src-attr 'unsafe-inline'",
  "report-to csp",
  "report-uri /api/csp-report",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "Content-Security-Policy-Report-Only", value: cspReportOnly },
  { key: "Reporting-Endpoints", value: 'csp="/api/csp-report"' },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  // עד ההשקה — חסימת אינדוקס במנועי חיפוש
  ...(isPublic ? [] : [{ key: "X-Robots-Tag", value: "noindex, nofollow" }]),
];

const config: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default config;
