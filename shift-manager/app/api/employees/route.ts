import { body, fail, guarded } from "@/lib/api";
import { cleanName, MAX_NAME } from "@/lib/shifts";
import { addEmployee } from "@/lib/store";

export const POST = (req: Request) =>
  guarded("admin", async () => {
    const name = cleanName((await body(req)).name);
    if (!name) return fail(400, `יש להזין שם, עד ${MAX_NAME} תווים`);
    const employee = await addEmployee(name);
    return employee ? Response.json({ employee }, { status: 201 }) : fail(409, "עובד בשם הזה כבר קיים");
  });
