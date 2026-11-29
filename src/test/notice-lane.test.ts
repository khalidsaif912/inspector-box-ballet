import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/* كل إشعار في منتصف أعلى الشاشة يمر عبر مسار واحد (public/game/notice-lane.js) فلا تتراكب الإشعارات
   ولا تغطي شريط HUD. هذا الاختبار يمنع إضافة إشعار جديد بموضع ثابت يتجاوز المسار. */
const lane = readFileSync("public/game/notice-lane.js", "utf8");
const css =
  readFileSync("public/game/game.css", "utf8") + readFileSync("public/game/ui.css", "utf8");
const html = readFileSync("public/game.html", "utf8");
const sw = readFileSync("public/sw.js", "utf8");
const game = readFileSync("public/game/game.js", "utf8");

const LANE = [
  "#inspector-badge",
  "#fire-banner",
  "#jam-banner",
  "#shift-chip",
  "#intro",
  "#toast",
  "#ballet-banner",
];

describe("notice lane", () => {
  it("is loaded by the game and cached for offline play", () => {
    expect(html).toContain('<script src="game/notice-lane.js"></script>');
    expect(html.indexOf("notice-lane.js")).toBeGreaterThan(html.indexOf("progress-game.js"));
    expect(sw).toContain('"./game/notice-lane.js"');
  });

  it("manages every top-centre notice in priority order", () => {
    let last = -1;
    for (const sel of LANE) {
      const at = lane.indexOf('sel: "' + sel + '"');
      expect(at, sel).toBeGreaterThan(last);
      last = at;
    }
  });

  it("every rule that places a lane notice lets the lane push it down", () => {
    for (const sel of LANE) {
      const name = sel.replace("#", "#?").replace(".", "\\.");
      const cls = sel === "#shift-chip" ? "\\.shift-chip" : sel;
      const rules = [...css.matchAll(new RegExp(cls + "\\{[^}]*?[;{]top:([^;}]+)", "g"))].map(
        (m) => m[1],
      );
      expect(rules.length, sel + " " + name).toBeGreaterThan(0);
      for (const top of rules) expect(top, sel).toMatch(/^max\(.*var\(--lane-min,0px\)\)$/);
    }
  });

  it("floating score tags never start on top of a notice", () => {
    expect(game).toContain("el.style.top = 'max(44%, var(--fx-min, 0px))';");
  });
});
