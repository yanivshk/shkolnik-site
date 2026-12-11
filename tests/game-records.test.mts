/** בדיקות לשיאי משחקים: ניקוי שם, ניקוד סביר, ושיא רק כשהוא גבוה מהקודם */
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkRecord, cleanName, hebrewOnly, isGame } from "../lib/game-records-core.ts";

test("שם פרטי: עברית בלבד, 2–10 תווים, בלי מילים פוגעניות", () => {
  assert.equal(cleanName("  נועה  "), "נועה");
  assert.equal(cleanName("Guy"), null);
  assert.equal(cleanName("תומר ש'"), "תומר ש'");
  assert.equal(cleanName("אבגדהוזחטי"), "אבגדהוזחטי");
  assert.equal(cleanName("אבגדהוזחטיכ"), null);
  assert.equal(cleanName("נועה1"), null);
  assert.equal(hebrewOnly("Noa נועה 12!"), "נועה ");
  assert.equal(hebrewOnly("אבגדהוזחטיכלמ").length, 10);
  assert.equal(cleanName("א"), null);
  assert.equal(cleanName("שם ארוך מדי מאוד מאוד"), null);
  assert.equal(cleanName("<script>"), null);
  assert.equal(cleanName("www.site"), null);
  assert.equal(cleanName("fuck you"), null);
  assert.equal(cleanName(123), null);
});

test("ניקוד: שלם, סביר לזמן המשחק, וגבוה מהשיא", () => {
  assert.ok(isGame("maze-munch") && isGame("space-invasion") && !isGame("x"));
  assert.deepEqual(checkRecord("maze-munch", { score: 5000, name: "דני", seconds: 120 }, null), { ok: true, score: 5000, name: "דני" });
  assert.equal(checkRecord("maze-munch", { score: 5000, name: "דני", seconds: 120 }, { score: 6000, name: "רון", at: "" }).ok, false);
  assert.equal(checkRecord("maze-munch", { score: 999999, name: "דני", seconds: 30 }, null).ok, false);
  assert.equal(checkRecord("space-invasion", { score: 12.5, name: "דני", seconds: 300 }, null).ok, false);
  assert.equal(checkRecord("space-invasion", { score: 800, name: "דני", seconds: 2 }, null).ok, false);
  assert.equal(checkRecord("space-invasion", { score: 800, name: "?", seconds: 200 }, null).ok, false);
});
