import { body, fail, guarded } from "@/lib/api";
import { isDate } from "@/lib/dates";
import { isShift, isSlot } from "@/lib/shifts";
import { setAssignment } from "@/lib/store";

export const PUT = (req: Request) =>
  guarded("admin", async () => {
    const { date, shift, slot, employeeId } = await body(req);
    const validId = employeeId === null || (Number.isInteger(employeeId) && (employeeId as number) > 0 && (employeeId as number) < 2 ** 31);
    if (!isDate(date) || !isShift(shift) || !isSlot(shift, slot) || !validId) return fail(400, "שיבוץ לא תקין");
    const result = await setAssignment(date, shift, slot, employeeId as number | null);
    if (result === "duplicate") return fail(409, "העובד כבר משובץ במשמרת הזו");
    if (result === "missing") return fail(404, "העובד אינו בסגל");
    return Response.json({ ok: true });
  });
