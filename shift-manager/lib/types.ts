export type Role = "admin" | "viewer";
export type Shift = "morning" | "night";
export type View = "week" | "month";

export type Employee = { id: number; name: string; active: boolean };
export type Assignment = { date: string; shift: Shift; slot: number; employeeId: number };
export type Schedule = {
  today: string;
  /** עובדים פעילים, וגם עובדים שהוסרו אך משובצים בטווח */
  employees: Employee[];
  assignments: Assignment[];
};
