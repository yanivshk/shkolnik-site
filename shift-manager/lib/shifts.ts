import type { Shift } from "./types.ts";

export const SHIFTS: Record<Shift, { label: string; hours: string; required: number }> = {
  morning: { label: "משמרת בוקר", hours: "08:00 – 20:00", required: 1 },
  night: { label: "משמרת לילה", hours: "20:00 – 08:00", required: 2 },
};
export const SHIFT_KEYS: Shift[] = ["morning", "night"];
export const MAX_NAME = 40;

export const isShift = (v: unknown): v is Shift => v === "morning" || v === "night";

export const isSlot = (shift: Shift, slot: unknown): slot is number =>
  Number.isInteger(slot) && (slot as number) >= 0 && (slot as number) < SHIFTS[shift].required;

export const slotKey = (date: string, shift: Shift, slot: number) => `${date}|${shift}|${slot}`;

/** שם נקי, או null אם ריק או ארוך מדי */
export function cleanName(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const name = v.replace(/\s+/g, " ").trim();
  return name && name.length <= MAX_NAME ? name : null;
}
