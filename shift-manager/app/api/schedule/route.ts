import { fail, guarded } from "@/lib/api";
import { daysBetween, isDate } from "@/lib/dates";
import { getSchedule } from "@/lib/store";

export const GET = (req: Request) =>
  guarded("viewer", async () => {
    const q = new URL(req.url).searchParams;
    const from = q.get("from"), to = q.get("to");
    if (!isDate(from) || !isDate(to)) return fail(400, "טווח תאריכים לא תקין");
    const days = daysBetween(from, to);
    if (days < 0 || days > 62) return fail(400, "טווח תאריכים לא תקין");
    return Response.json(await getSchedule(from, to));
  });
