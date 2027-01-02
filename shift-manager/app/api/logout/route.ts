import { guarded } from "@/lib/api";
import { logout } from "@/lib/auth";

export const POST = () =>
  guarded(null, async () => {
    await logout();
    return Response.json({ ok: true });
  });
