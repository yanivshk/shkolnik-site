/**
 * קולט דיווחי CSP (מצב Report-Only) ורושם אותם ללוגים של Vercel — בלי לשמור ובלי להחזיר מידע.
 * תומך בשני הפורמטים: application/csp-report (report-uri, Firefox) ו-application/reports+json (Reporting API).
 */
export const dynamic = "force-dynamic";

const MAX = 16_000; // דיווח גדול מזה — נחתך
type Raw = Record<string, unknown>;

function pick(r: Raw) {
  const s = (k: string) => (typeof r[k] === "string" ? (r[k] as string).slice(0, 300) : undefined);
  return {
    directive: s("effective-directive") ?? s("effectiveDirective") ?? s("violated-directive"),
    blocked: s("blocked-uri") ?? s("blockedURL"),
    page: s("document-uri") ?? s("documentURL"),
    source: s("source-file") ?? s("sourceFile"),
    line: r["line-number"] ?? r["lineNumber"],
    sample: s("script-sample") ?? s("sample"),
  };
}

export async function POST(req: Request) {
  try {
    const text = (await req.text()).slice(0, MAX);
    const body = JSON.parse(text) as unknown;
    const list: Raw[] = Array.isArray(body)
      ? body.filter((x) => x && typeof x === "object" && (x as Raw).type === "csp-violation").map((x) => ((x as Raw).body ?? {}) as Raw)
      : body && typeof body === "object" && (body as Raw)["csp-report"] ? [(body as Raw)["csp-report"] as Raw] : [];
    for (const r of list.slice(0, 20)) {
      const v = pick(r);
      // דיווחים מתוספי דפדפן אינם מהאתר — לא רושמים
      if (v.source?.startsWith("chrome-extension") || v.source?.startsWith("moz-extension") || v.blocked?.includes("extension")) continue;
      console.log("[csp-report]", JSON.stringify(v));
    }
  } catch { /* דיווח לא תקין — מתעלמים */ }
  return new Response(null, { status: 204 });
}
