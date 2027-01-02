import "server-only";
import { randomBytes } from "node:crypto";
import { Pool } from "pg";
import { cleanName } from "./shifts";

export class ConfigError extends Error {}

/** האילוצים במסד הם קו ההגנה האחרון: עובד אחד בבוקר, שניים שונים בלילה. */
const SCHEMA = `
create table if not exists meta (key text primary key, value text not null);
create table if not exists employees (
  id serial primary key,
  name text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index if not exists employees_active_name on employees (lower(name)) where active;
create table if not exists assignments (
  date date not null,
  shift text not null,
  slot smallint not null,
  employee_id integer not null references employees (id),
  primary key (date, shift, slot),
  unique (date, shift, employee_id),
  check ((shift = 'morning' and slot = 0) or (shift = 'night' and slot in (0, 1)))
);
create index if not exists assignments_employee on assignments (employee_id, date);
create table if not exists login_attempts (
  ip text primary key,
  count integer not null,
  resets_at timestamptz not null
);
`;

const g = globalThis as unknown as { shiftPool?: Pool; shiftReady?: Promise<void> };

async function init(pool: Pool) {
  const c = await pool.connect();
  try {
    await c.query("begin");
    // נעילה: כמה מופעי שרת עשויים לעלות יחד
    await c.query("select pg_advisory_xact_lock(727401)");
    await c.query(SCHEMA);
    await c.query("insert into meta values ('session_secret', $1) on conflict do nothing", [randomBytes(32).toString("hex")]);
    const names = (process.env.SEED_EMPLOYEES ?? "").split(",").map(cleanName).filter((n) => n !== null);
    if (names.length) {
      const first = await c.query("insert into meta values ('seeded', '1') on conflict do nothing");
      if (first.rowCount) {
        await c.query("insert into employees (name) select unnest($1::text[]) on conflict do nothing", [names]);
      }
    }
    await c.query("commit");
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

/** מאגר חיבורים מוכן לשימוש; הסכמה נוצרת אוטומטית בפנייה הראשונה */
export async function db(): Promise<Pool> {
  if (!g.shiftPool) {
    const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    if (!connectionString) throw new ConfigError("לא הוגדר מסד נתונים (DATABASE_URL)");
    g.shiftPool = new Pool({ connectionString, max: 3, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 10_000 });
    g.shiftPool.on("error", (e) => console.error("pg pool", e));
  }
  g.shiftReady ??= init(g.shiftPool).catch((e) => {
    g.shiftReady = undefined;
    throw e;
  });
  await g.shiftReady;
  return g.shiftPool;
}
