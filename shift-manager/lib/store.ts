import "server-only";
import { db } from "./db";
import { todayInIsrael } from "./dates";
import type { Employee, Schedule, Shift } from "./types";

export async function getSchedule(from: string, to: string): Promise<Schedule> {
  const pool = await db();
  const [employees, assignments] = await Promise.all([
    pool.query<Employee>(
      `select id, name, active from employees e
       where active or exists (select 1 from assignments a where a.employee_id = e.id and a.date between $1 and $2)
       order by name`,
      [from, to],
    ),
    pool.query(
      `select to_char(date, 'YYYY-MM-DD') as date, shift, slot, employee_id as "employeeId"
       from assignments where date between $1 and $2 order by date, shift, slot`,
      [from, to],
    ),
  ]);
  return { today: todayInIsrael(), employees: employees.rows, assignments: assignments.rows };
}

const isUnique = (e: unknown) => (e as { code?: string })?.code === "23505";

export async function setAssignment(date: string, shift: Shift, slot: number, employeeId: number | null) {
  const pool = await db();
  if (employeeId === null) {
    await pool.query("delete from assignments where date = $1 and shift = $2 and slot = $3", [date, shift, slot]);
    return "ok" as const;
  }
  try {
    // for share: מונע שיבוץ של עובד שמוסר באותו רגע
    const r = await pool.query(
      `insert into assignments (date, shift, slot, employee_id)
       select $1::date, $2::text, $3::smallint, id from employees where id = $4 and active for share
       on conflict (date, shift, slot) do update set employee_id = excluded.employee_id`,
      [date, shift, slot, employeeId],
    );
    return r.rowCount ? ("ok" as const) : ("missing" as const);
  } catch (e) {
    if (isUnique(e)) return "duplicate" as const;
    throw e;
  }
}

export async function addEmployee(name: string): Promise<Employee | null> {
  const { rows } = await (await db()).query<Employee>(
    "insert into employees (name) values ($1) on conflict do nothing returning id, name, active",
    [name],
  );
  return rows[0] ?? null;
}

/** מסיר עובד מהסגל ומפנה את משמרותיו מהיום והלאה; ההיסטוריה נשמרת. מחזיר כמה משמרות פונו. */
export async function removeEmployee(id: number): Promise<number | null> {
  const c = await (await db()).connect();
  try {
    await c.query("begin");
    const r = await c.query("update employees set active = false where id = $1 and active", [id]);
    const freed = await c.query("delete from assignments where employee_id = $1 and date >= $2", [id, todayInIsrael()]);
    await c.query("commit");
    return r.rowCount ? (freed.rowCount ?? 0) : null;
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
