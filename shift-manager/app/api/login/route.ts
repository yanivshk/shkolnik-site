import { body, fail, guarded } from "@/lib/api";
import { login } from "@/lib/auth";

export const POST = (req: Request) =>
  guarded(null, async () => {
    const { password } = await body(req);
    if (typeof password !== "string" || !password || password.length > 200) return fail(400, "יש להזין סיסמה");
    // ב-Vercel הכותרת נקבעת על ידי הפלטפורמה ואינה ניתנת לזיוף
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
    const result = await login(password, ip);
    if (result === "blocked") return fail(429, "יותר מדי ניסיונות. נסו שוב בעוד 15 דקות");
    if (result === "wrong") return fail(401, "סיסמה שגויה");
    return Response.json({ role: result });
  });
