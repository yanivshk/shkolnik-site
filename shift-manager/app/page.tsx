import { Login } from "@/components/login";
import { ScheduleApp } from "@/components/schedule-app";
import { getRole } from "@/lib/auth";
import { isDate, rangeOf, todayInIsrael } from "@/lib/dates";
import { ConfigError } from "@/lib/db";
import { getSchedule } from "@/lib/store";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ view?: string; date?: string }> };

async function load(searchParams: Props["searchParams"]) {
  const role = await getRole();
  if (!role) return null;
  const q = await searchParams;
  const view = q.view === "month" ? ("month" as const) : ("week" as const);
  const date = isDate(q.date) ? q.date : todayInIsrael();
  const { from, to } = rangeOf(view, date);
  return { role, initialView: view, initialDate: date, initial: await getSchedule(from, to) };
}

export default async function Page({ searchParams }: Props) {
  let data;
  try {
    data = await load(searchParams);
  } catch (e) {
    if (!(e instanceof ConfigError)) throw e;
    return <Login notice={e.message} />;
  }
  return data ? <ScheduleApp {...data} /> : <Login />;
}
