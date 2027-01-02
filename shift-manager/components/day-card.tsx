"use client";

import { Moon, Plus, Sun } from "lucide-react";
import { formatDate, weekday, weekdayName } from "@/lib/dates";
import { SHIFT_KEYS, SHIFTS, slotKey } from "@/lib/shifts";
import type { Shift } from "@/lib/types";
import type { Target } from "./employee-picker";

const TINT: Record<Shift, { box: string; text: string; Icon: typeof Sun }> = {
  morning: { box: "border-amber-400/15 bg-amber-400/[0.06]", text: "text-amber-300", Icon: Sun },
  night: { box: "border-indigo-400/20 bg-indigo-500/10", text: "text-indigo-300", Icon: Moon },
};

export function DayCard({ date, today, slots, names, filter, canEdit, compact, onEdit }: {
  date: string;
  today: boolean;
  slots: Record<string, number>;
  names: Map<number, string>;
  filter: number | null;
  canEdit: boolean;
  compact: boolean;
  onEdit: (t: Target) => void;
}) {
  return (
    <article
      aria-current={today ? "date" : undefined}
      className={`flex min-w-0 flex-col gap-2 rounded-xl border bg-zinc-900/60 p-3 ${compact ? "lg:gap-1.5 lg:p-2" : ""} ${today ? "border-indigo-400" : "border-zinc-800"}`}
    >
      <header className="flex flex-wrap items-baseline justify-between gap-x-2">
        <h2 className={`text-sm font-semibold ${compact ? "lg:text-xs" : ""}`}>
          {weekday(date) === 6 ? "שבת" : `יום ${weekdayName(date)}`}
          {today && <span className="ms-1.5 font-medium text-indigo-300">היום</span>}
        </h2>
        <time dateTime={date} className="text-xs text-zinc-400 tabular-nums">{formatDate(date)}</time>
      </header>

      {SHIFT_KEYS.map((shift) => {
        const { label, hours, required } = SHIFTS[shift];
        const { box, text, Icon } = TINT[shift];
        const ids = Array.from({ length: required }, (_, i) => slots[slotKey(date, shift, i)] as number | undefined);
        const missing = ids.filter((id) => id === undefined).length;
        return (
          <section key={shift} aria-label={`${label}, ${formatDate(date)}`} className={`rounded-lg border p-2 ${box}`}>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <h3 className={`flex items-center gap-1.5 text-xs font-medium ${text}`}>
                <Icon className="size-3.5 shrink-0" aria-hidden />
                {compact ? <><span className="lg:hidden">{label}</span><span className="max-lg:hidden">{label.replace("משמרת ", "")}</span></> : label}
              </h3>
              {missing > 0 && (
                <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-[11px] leading-4 font-medium text-red-300">חסר {missing}</span>
              )}
              <span dir="ltr" className={`w-full text-end text-[11px] text-zinc-400 tabular-nums ${compact ? "lg:hidden" : ""}`}>{hours}</span>
            </div>
            <ul className="space-y-1">
              {ids.map((id, slot) => {
                const name = id === undefined ? null : (names.get(id) ?? "—");
                const look = `flex w-full min-w-0 items-center rounded-md px-2 text-start text-sm ${compact ? "min-h-11 lg:min-h-7 lg:text-xs" : "min-h-11 lg:min-h-9"} ${
                  name ? "bg-zinc-950/50" : "border border-dashed border-zinc-600 text-zinc-400"
                } ${filter !== null && id !== filter ? "opacity-35" : ""} ${filter !== null && id === filter ? "font-semibold ring-1 ring-zinc-300" : ""}`;
                const content = name ? <span className="truncate" title={name}>{name}</span> : canEdit ? <><Plus className="me-1 size-3.5 shrink-0" aria-hidden />שיבוץ</> : "לא אויש";
                return (
                  <li key={slot}>
                    {canEdit ? (
                      <button
                        onClick={() => onEdit({ date, shift, slot })}
                        aria-label={`${label}, ${formatDate(date)}: ${name ? `${name}, החלפה או הסרה` : "שיבוץ עובד"}`}
                        className={`${look} transition-colors hover:bg-zinc-800`}
                      >
                        {content}
                      </button>
                    ) : (
                      <div className={look}>{content}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </article>
  );
}
