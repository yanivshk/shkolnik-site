import { fail, guarded } from "@/lib/api";
import { removeEmployee } from "@/lib/store";

export const DELETE = (_req: Request, { params }: { params: Promise<{ id: string }> }) =>
  guarded("admin", async () => {
    const { id } = await params;
    if (!/^[1-9]\d{0,8}$/.test(id)) return fail(400, "עובד לא תקין");
    const freed = await removeEmployee(Number(id));
    return freed === null ? fail(404, "העובד אינו בסגל") : Response.json({ freed });
  });
