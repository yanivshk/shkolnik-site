"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, LogOut, Users } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/client";
import { daysIn, isDate, rangeOf, rangeTitle, step, weekday } from "@/lib/dates";
import { SHIFT_KEYS, SHIFTS, slotKey } from "@/lib/shifts";
import type { Employee, Role, Schedule, View } from "@/lib/types";
import { DayCard } from "./day-card";
import { EmployeePicker, type Target } from "./employee-picker";
import { Roster } from "./roster";

type Slots = Record<string, number>;

/** מחליף את כל השיבוצים שבטווח בנתונים מהשרת ומשאיר שבועות אחרים שכבר נטענו */
function merge(prev: Slots, from: string, to: string, s: Schedule): Slots {
  const next: Slots = {};
  for (const [k, v] of Object.entries(prev)) {
    const d = k.slice(0, 10);
    if (d < from || d > to) next[k] = v;
  }
  for (const a of s.assignments) next[slotKey(a.date, a.shift, a.slot)] = a.employeeId;
  return next;
}

export function ScheduleApp({ role, initial, initialView, initialDate }: {
  role: Role; initial: Schedule; initialView: View; initialDate: string;
}) {
  const canEdit = role === "admin";
  const first = rangeOf(initialView, initialDate);

  const [view, setView] = useState(initialView);
  const [date, setDate] = useState(initialDate);
  const [today, setToday] = useState(initial.today);
  const [employees, setEmployees] = useState<Map<number, Employee>>(() => new Map(initial.employees.map((e) => [e.id, e])));
  const [slots, setSlots] = useState<Slots>(() => merge({}, first.from, first.to, initial));
  const [loaded, setLoaded] = useState<Set<string>>(() => new Set(daysIn(first.from, first.to)));
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<number | null>(null);
  const [target, setTarget] = useState<Target | null>(null);
  const [roster, setRoster] = useState(false);

  const { from, to } = rangeOf(view, date);
  const days = useMemo(() => daysIn(from, to), [from, to]);
  const ready = days.every((d) => loaded.has(d));

  /** השמירות נשלחות בזו אחר זו, כדי ששני שינויים מהירים באותו מקום לא יתחלפו בסדר */
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const edits = useRef(0);
  const range = useRef({ from, to });
  useEffect(() => { range.current = { from, to }; }, [from, to]);

  const load = useCallback(async (f: string, t: string): Promise<void> => {
    await queue.current;
    const before = edits.current;
    const s = await api<Schedule>(`/api/schedule?from=${f}&to=${t}`);
    // נערך משהו בזמן הטעינה: התשובה כבר ישנה
    if (edits.current !== before) return load(f, t);
    setToday(s.today);
    setSlots((p) => merge(p, f, t, s));
    setLoaded((p) => new Set([...p, ...daysIn(f, t)]));
    setEmployees((p) => {
      const next = new Map([...p].map(([id, e]) => [id, { ...e, active: false }]));
      for (const e of s.employees) next.set(e.id, e);
      return next;
    });
  }, []);

  const refresh = useCallback(async () => {
    setFailed(false);
    try {
      await load(range.current.from, range.current.to);
    } catch (e) {
      setFailed(true);
      toast.error((e as Error).message);
    }
  }, [load]);

  const mounted = useRef(false);
  useEffect(() => {
    if (!mounted.current) { mounted.current = true; return; }
    window.history.replaceState(null, "", `?view=${view}&date=${date}`);
  }, [view, date]);

  const lastRange = useRef(`${from}${to}`);
  useEffect(() => {
    if (lastRange.current === `${from}${to}`) return;
    lastRange.current = `${from}${to}`;
    range.current = { from, to };
    void refresh();
  }, [from, to, refresh]);

  // חזרה ללשונית: מרעננים, כדי שצופים יראו שינויים שנעשו בינתיים
  useEffect(() => {
    const onVisible = () => document.visibilityState === "visible" && void refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);

  // בטלפון הימים מסודרים בטור: בכניסה ובלחיצה על "היום" גוללים אל היום הנוכחי
  const todayRef = useRef<HTMLDivElement>(null);
  const [jump, setJump] = useState(1);
  const jumped = useRef(0);
  useEffect(() => {
    if (!ready || jumped.current === jump) return;
    jumped.current = jump;
    if (window.matchMedia("(max-width: 639px)").matches) todayRef.current?.scrollIntoView({ block: "start" });
  }, [ready, jump]);

  const go = (d: string) => isDate(d) && setDate(d);

  function assign(t: Target, id: number | null) {
    const key = slotKey(t.date, t.shift, t.slot);
    const set = (v: number | null | undefined) =>
      setSlots((p) => {
        const next = { ...p };
        if (v == null) delete next[key];
        else next[key] = v;
        return next;
      });
    const previous = slots[key];
    setTarget(null);
    set(id);
    edits.current++;
    queue.current = queue.current.then(async () => {
      try {
        await api("/api/assignments", "PUT", { ...t, employeeId: id });
        toast.success(id === null ? "השיבוץ הוסר" : "השיבוץ נשמר", { id: "saved" });
      } catch (e) {
        set(previous);
        toast.error(`השינוי לא נשמר: ${(e as Error).message}`);
        setTimeout(() => void refresh());
      }
    });
  }

  async function signOut() {
    try {
      await queue.current;
      await api("/api/logout", "POST");
      window.location.assign("/");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  const names = useMemo(() => new Map([...employees.values()].map((e) => [e.id, e.name])), [employees]);
  const sorted = useMemo(() => [...employees.values()].sort((a, b) => a.name.localeCompare(b.name, "he")), [employees]);

  const { missing, mine, mineDays } = useMemo(() => {
    let missing = 0, mine = 0;
    const mineDays = new Set<string>();
    for (const d of days)
      for (const s of SHIFT_KEYS)
        for (let i = 0; i < SHIFTS[s].required; i++) {
          const id = slots[slotKey(d, s, i)];
          if (id === undefined) missing++;
          else if (id === filter) { mine++; mineDays.add(d); }
        }
    return { missing, mine, mineDays };
  }, [days, slots, filter]);

  const filterOptions = sorted.filter((e) => e.active || e.id === filter || days.some((d) => SHIFT_KEYS.some((s) => [0, 1].some((i) => slots[slotKey(d, s, i)] === e.id))));
  const unit = view === "week" ? "שבוע" : "חודש";
  const iconBtn = "grid size-11 shrink-0 place-items-center rounded-lg border border-zinc-800 text-zinc-300 transition-colors hover:bg-zinc-800 lg:size-9";
  const status = !ready ? "" : filter !== null
    ? mine === 0 ? "אין משמרות בטווח הזה" : mine === 1 ? "משמרת אחת" : `${mine} משמרות`
    : missing === 0 ? "כל המשמרות מאוישות" : missing === 1 ? "חסר שיבוץ אחד" : `חסרים ${missing} שיבוצים`;

  return (
    <div className="mx-auto max-w-[1600px] px-3 pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-6">
      <header className="flex h-16 items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <CalendarDays className="size-5 shrink-0 text-indigo-400" aria-hidden />
          <h1 className="truncate text-base font-semibold">ניהול משמרות</h1>
          {!canEdit && <span className="shrink-0 rounded-full border border-zinc-700 px-2 py-0.5 text-xs text-zinc-400">צפייה בלבד</span>}
        </div>
        <div className="flex gap-2">
          {canEdit && (
            <button onClick={() => setRoster(true)} className="flex h-11 items-center gap-2 rounded-lg border border-zinc-800 px-3 text-sm text-zinc-200 transition-colors hover:bg-zinc-800 lg:h-9">
              <Users className="size-4" aria-hidden /> עובדים
            </button>
          )}
          <button onClick={signOut} aria-label="התנתקות" title="התנתקות" className={iconBtn}><LogOut className="size-4" /></button>
        </div>
      </header>

      <div className="sticky top-0 z-10 -mx-3 flex flex-wrap items-center gap-2 border-y border-zinc-800 bg-zinc-950 px-3 py-2.5 sm:-mx-6 sm:px-6">
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <button onClick={() => go(step(view, date, -1))} aria-label={`${unit} קודם`} title={`${unit} קודם`} className={iconBtn}><ChevronRight className="size-4" /></button>
          <button onClick={() => { go(today); setJump((n) => n + 1); }} className="h-11 shrink-0 rounded-lg border border-zinc-800 px-3 text-sm transition-colors hover:bg-zinc-800 lg:h-9">היום</button>
          <button onClick={() => go(step(view, date, 1))} aria-label={`${unit} הבא`} title={`${unit} הבא`} className={iconBtn}><ChevronLeft className="size-4" /></button>
          <p aria-live="polite" className="min-w-0 flex-1 text-sm font-medium tabular-nums sm:ms-2">{rangeTitle(view, date)}</p>
        </div>
        <div className="flex w-full items-center gap-2 sm:ms-auto sm:w-auto">
          <select
            value={filter ?? ""}
            onChange={(e) => setFilter(e.target.value ? Number(e.target.value) : null)}
            aria-label="סינון לפי עובד"
            className="h-11 min-w-0 flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2 text-base text-zinc-200 sm:w-44 sm:flex-none lg:h-9 lg:text-sm"
          >
            <option value="">כל העובדים</option>
            {filterOptions.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
          <div role="group" aria-label="תצוגה" className="flex shrink-0 rounded-lg border border-zinc-800 p-0.5">
            {(["week", "month"] as const).map((v) => (
              <button
                key={v}
                aria-pressed={view === v}
                onClick={() => setView(v)}
                className="h-10 rounded-md px-3 text-sm text-zinc-400 transition-colors hover:text-zinc-100 aria-pressed:bg-zinc-800 aria-pressed:text-zinc-100 lg:h-8"
              >
                {v === "week" ? "שבוע" : "חודש"}
              </button>
            ))}
          </div>
        </div>
      </div>

      <p role="status" className={`min-h-11 py-3 text-sm ${filter === null && missing > 0 ? "text-red-300" : "text-zinc-400"}`}>{status}</p>

      <main aria-busy={!ready} className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${view === "week" ? "lg:grid-cols-4 xl:grid-cols-7" : "lg:grid-cols-7 lg:gap-2"}`}>
        {!ready && failed ? (
          <div className="col-span-full py-16 text-center">
            <p className="text-sm text-zinc-400">הסידור לא נטען.</p>
            <button onClick={() => void refresh()} className="mt-4 h-11 rounded-lg bg-zinc-100 px-5 text-sm font-semibold text-zinc-900 hover:bg-white">ניסיון נוסף</button>
          </div>
        ) : (
          <>
            {view === "month" && weekday(from) > 0 && <div className="max-lg:hidden" style={{ gridColumn: `span ${weekday(from)}` }} />}
            {days.map((d) =>
              ready ? (
                <div key={d} ref={d === today ? todayRef : undefined} className={`grid min-w-0 scroll-mt-32 ${filter !== null && !mineDays.has(d) ? "max-sm:hidden" : ""}`}>
                  <DayCard date={d} today={d === today} slots={slots} names={names} filter={filter} canEdit={canEdit} compact={view === "month"} onEdit={setTarget} />
                </div>
              ) : (
                <div key={d} className={`animate-pulse rounded-xl border border-zinc-800 bg-zinc-900/60 motion-reduce:animate-none ${view === "month" ? "h-64 lg:h-44" : "h-72"}`} />
              ),
            )}
          </>
        )}
      </main>

      {target && (
        <EmployeePicker
          key={slotKey(target.date, target.shift, target.slot)}
          target={target}
          employees={sorted}
          currentId={slots[slotKey(target.date, target.shift, target.slot)]}
          busyIds={[0, 1].filter((i) => i !== target.slot).map((i) => slots[slotKey(target.date, target.shift, i)]).filter((id) => id !== undefined)}
          onPick={(id) => assign(target, id)}
          onClose={() => setTarget(null)}
          onManage={() => { setTarget(null); setRoster(true); }}
        />
      )}
      {roster && <Roster employees={sorted} onChanged={() => load(range.current.from, range.current.to)} onClose={() => setRoster(false)} />}
    </div>
  );
}
