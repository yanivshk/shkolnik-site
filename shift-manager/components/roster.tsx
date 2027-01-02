"use client";

import { useState } from "react";
import { Trash2, UserPlus } from "lucide-react";
import { api } from "@/lib/client";
import { MAX_NAME } from "@/lib/shifts";
import type { Employee } from "@/lib/types";
import { Sheet } from "./sheet";

export function Roster({ employees, onChanged, onClose }: {
  employees: Employee[]; onChanged: () => Promise<void>; onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  // בתוך החלון ולא כטוסט: dialog מכסה את הטוסטים
  const [note, setNote] = useState<{ text: string; error: boolean } | null>(null);
  const [confirming, setConfirming] = useState<number | null>(null);
  const active = employees.filter((e) => e.active);

  async function run(action: () => Promise<string>) {
    setBusy(true);
    setNote(null);
    try {
      const message = await action();
      await onChanged();
      setNote({ text: message, error: false });
    } catch (e) {
      setNote({ text: (e as Error).message, error: true });
    } finally {
      setBusy(false);
    }
  }

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const r = await api<{ employee: Employee }>("/api/employees", "POST", { name });
      setName("");
      return `${r.employee.name} בסגל`;
    });
  };

  const remove = (emp: Employee) =>
    run(async () => {
      const { freed } = await api<{ freed: number }>(`/api/employees/${emp.id}`, "DELETE");
      setConfirming(null);
      if (!freed) return `${emp.name} הוסר/ה מהסגל`;
      return `${emp.name} הוסר/ה מהסגל, ${freed === 1 ? "ומשמרת אחת התפנתה" : `ו-${freed} משמרות התפנו`}`;
    });

  return (
    <Sheet title="סגל עובדים" subtitle={active.length === 1 ? "עובד אחד" : `${active.length} עובדים`} onClose={onClose}>
      <form onSubmit={add} className="flex gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          maxLength={MAX_NAME}
          placeholder="שם העובד"
          aria-label="שם העובד"
          className="h-11 min-w-0 flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-base placeholder:text-zinc-500"
        />
        <button disabled={busy || !name.trim()} className="flex h-11 shrink-0 items-center gap-2 rounded-lg bg-zinc-100 px-4 text-sm font-semibold text-zinc-900 hover:bg-white disabled:opacity-50">
          <UserPlus className="size-4" aria-hidden /> הוספה
        </button>
      </form>
      <p role="status" className={`mt-2 min-h-5 text-sm ${note?.error ? "text-red-300" : "text-emerald-300"}`}>{note?.text}</p>
      <ul className="mt-1 min-h-40 flex-1 divide-y divide-zinc-800 overflow-y-auto overscroll-contain">
        {active.map((e) => (
          <li key={e.id} className="py-1">
            <div className="flex min-h-11 items-center justify-between gap-3 ps-1">
              <span className="min-w-0 truncate text-sm">{e.name}</span>
              {confirming === e.id ? (
                <span className="flex shrink-0 gap-2">
                  <button disabled={busy} onClick={() => remove(e)} className="h-10 rounded-lg bg-red-500/15 px-3 text-sm font-medium text-red-300 hover:bg-red-500/25 disabled:opacity-50">הסרה</button>
                  <button onClick={() => setConfirming(null)} className="h-10 rounded-lg px-3 text-sm text-zinc-300 hover:bg-zinc-800">ביטול</button>
                </span>
              ) : (
                <button onClick={() => setConfirming(e.id)} aria-label={`הסרת ${e.name}`} className="grid size-10 shrink-0 place-items-center rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-red-300">
                  <Trash2 className="size-4" />
                </button>
              )}
            </div>
            {confirming === e.id && <p className="pb-2 ps-1 text-xs text-zinc-400">משמרות מהיום והלאה יתפנו. משמרות עבר יישמרו.</p>}
          </li>
        ))}
        {active.length === 0 && <li className="py-8 text-center text-sm text-zinc-400">הוסיפו את העובד הראשון</li>}
      </ul>
    </Sheet>
  );
}
