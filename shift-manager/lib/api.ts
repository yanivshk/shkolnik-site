import "server-only";
import { getRole } from "./auth";
import { ConfigError } from "./db";
import type { Role } from "./types";

export const fail = (status: number, error: string) => Response.json({ error }, { status });

/** עטיפה לכל נתיב: אכיפת תפקיד בשרת וטיפול אחיד בשגיאות */
export async function guarded(need: Role | null, run: () => Promise<Response>): Promise<Response> {
  try {
    if (need) {
      const role = await getRole();
      if (!role) return fail(401, "פג תוקף ההתחברות");
      if (need === "admin" && role !== "admin") return fail(403, "אין הרשאת עריכה");
    }
    return await run();
  } catch (e) {
    if (e instanceof ConfigError) return fail(503, e.message);
    console.error(e);
    return fail(500, "שגיאת שרת, נסו שוב");
  }
}

export async function body(req: Request): Promise<Record<string, unknown>> {
  const v: unknown = await req.json().catch(() => null);
  return v && typeof v === "object" ? (v as Record<string, unknown>) : {};
}
