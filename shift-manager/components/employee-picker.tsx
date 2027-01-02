"use client";

import { useState } from "react";
import { Check, UserMinus } from "lucide-react";
import { formatDate, weekdayName } from "@/lib/dates";
import { SHIFTS } from "@/lib/shifts";
import type { Employee, Shift } from "@/lib/types";
import { Sheet } from "./sheet";

export type Target = { date: string; shift: Shift; slot: number };

export function EmployeePicker({ target, employees, currentId, busyIds, onPick, onClose, onManage }: {
  target: Target;
  employees: Employee[];
  currentId?: number;
  /** מי שכבר משובץ במקום האחר באותה משמרת */
  busyIds: number[];
  onPick: (id: number | null) => void;
  onClose: () => void;
  onManage: () => void;
}) {
  const [q, setQ] = useState("");
  // פוקוס אוטומטי רק עם עכבר, כדי שבטלפון המקלדת לא תכסה את הרשימה
  const [fine] = useState(() => window.matchMedia("(pointer: fine)").matches);
  const active = employees.filter((e) => e.active);
  const shown = active.filter((e) => e.name.toLowerCase().includes(q.trim().toLowerCase()));
  const { label, hours } = SHIFTS[target.shift];

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const first = shown.find((x) => !busyIds.includes(x.id));
    if (q.trim() && first) onPick(first.id);
  }

  return (
    <Sheet title={label} subtitle={`יום ${weekdayName(target.date)}, ${formatDate(target.date)} · \u2066${hours}\u2069`} onClose={onClose}>
      {active.length === 0 ? (
        <div className="py-6 text-center">
          <p className="text-sm text-zinc-400">אין עדיין עובדים בסגל.</p>
          <button onClick={onManage} className="mt-4 h-11 rounded-lg bg-zinc-100 px-5 text-sm font-semibold text-zinc-900 hover:bg-white">הוספת עובדים</button>
        </div>
      ) : (
        <>
          <form onSubmit={submit}>
            <input
              autoFocus={fine}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="חיפוש עובד"
              aria-label="חיפוש עובד"
              className="h-11 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-base placeholder:text-zinc-500"
            />
          </form>
          <ul className="-mx-1 mt-3 min-h-40 flex-1 overflow-y-auto overscroll-contain p-1">
            {shown.map((e) => {
              const busy = busyIds.includes(e.id), current = e.id === currentId;
              return (
                <li key={e.id}>
                  <button
                    disabled={busy}
                    onClick={() => (current ? onClose() : onPick(e.id))}
                    className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 text-start text-sm hover:bg-zinc-800 disabled:text-zinc-500 disabled:hover:bg-transparent"
                  >
                    <span className="min-w-0 truncate">{e.name}</span>
                    {current && <Check className="size-4 shrink-0 text-indigo-400" aria-label="משובץ כעת" />}
                    {busy && <span className="shrink-0 text-xs">כבר במשמרת</span>}
                  </button>
                </li>
              );
            })}
            {shown.length === 0 && <li className="px-3 py-6 text-center text-sm text-zinc-400">לא נמצא עובד בשם הזה</li>}
          </ul>
          {currentId !== undefined && (
            <button onClick={() => onPick(null)} className="mt-3 flex h-11 items-center justify-center gap-2 rounded-lg border border-zinc-700 text-sm text-red-300 hover:bg-red-500/10">
              <UserMinus className="size-4" aria-hidden /> הסרה מהמשמרת
            </button>
          )}
        </>
      )}
    </Sheet>
  );
}
