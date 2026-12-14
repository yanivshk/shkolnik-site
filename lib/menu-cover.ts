/**
 * דגל גלובלי קטן: "התפריט מכסה את העמוד" (נגרר או פתוח).
 * לולאות ציור של משחקים בודקות אותו ומדלגות על ציור כשהמשחק לא רץ — פחות עבודה בזמן גרירת התריס.
 */
type W = typeof globalThis & { __menuCover?: boolean };
export const menuCovering = () => (globalThis as W).__menuCover === true;
export const setMenuCover = (on: boolean) => { (globalThis as W).__menuCover = on; };
