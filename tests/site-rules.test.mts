/** כללי האתר שחייבים להישמר גם באריחים ובמשחקים עתידיים */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, existsSync } from "node:fs";

const root = new URL("..", import.meta.url).pathname;

test("לכל אריח (עמוד באפליקציה) יש תריס גלילה — דרך SubPage / ProfileArticle / SiteMenu, בלי לכבות אותו", () => {
  const pages = readdirSync(`${root}app`, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(`${root}app/${d.name}/page.tsx`))
    .map((d) => d.name);
  assert.ok(pages.length > 10);
  for (const p of pages) {
    const src = readFileSync(`${root}app/${p}/page.tsx`, "utf8");
    assert.ok(/<(SubPage|ProfileArticle|SiteMenu)\b/.test(src), `לאריח /${p} אין תריס גלילה — עטפו אותו ב-SubPage`);
    assert.ok(!/edgeHandle=\{false\}/.test(src), `באריח /${p} התריס כבוי`);
  }
  const sub = readFileSync(`${root}components/subpage.tsx`, "utf8");
  assert.ok(!/edgeHandle=\{false\}/.test(sub), "SubPage מכבה את התריס");
});

test("משחק בשתי ידיים: כפתור הפעולה בצד שמאל, התנועה (ג'ויסטיק) בצד ימין", () => {
  const src = readFileSync(`${root}components/platform-pad.tsx`, "utf8");
  assert.match(src, /dir="ltr"/, "סדר הצדדים נקבע משמאל לימין");
  const btn = src.indexOf('aria-label="קפיצה"'), stick = src.indexOf('role="group"');
  assert.ok(btn > 0 && stick > 0 && btn < stick, "הכפתור צריך להופיע לפני (משמאל ל-) הג'ויסטיק");
});
