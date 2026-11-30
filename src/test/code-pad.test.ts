import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

/* لوحة رقم الطوارئ: العرض في code-pad.js فقط، ومنطق الإدخال يبقى في game.js. */
const src = readFileSync("public/game/code-pad.js", "utf8");
const html = readFileSync("public/game.html", "utf8");
const sw = readFileSync("public/sw.js", "utf8");
const prep = readFileSync("scripts/prepare-site.sh", "utf8");
const css = readFileSync("public/game/fire-alert.css", "utf8");

type View = {
  slotsHtml: (t: string) => string;
  state: (t: string) => string;
  seconds: (t: string) => number;
};
const ctx: { module: { exports: View | Record<string, never> } } = { module: { exports: {} } };
runInNewContext(src, ctx);
const view = ctx.module.exports as View;

describe("emergency code pad view", () => {
  it("renders eight slots with the cursor on the first empty one", () => {
    const h = view.slotsHtml("243••••••".slice(0, 8));
    expect(h.match(/cp-slot/g)?.length).toBe(8);
    expect(h).toContain('<span class="cp-slot f">2</span>');
    expect(h).toContain('class="cp-slot cur gap"');
  });

  it("reads success, error and remaining seconds from game.js text", () => {
    expect(view.state("✅ تم تأكيد الإخلاء +30")).toBe("ok");
    expect(view.state("✖ رقم غير صحيح — حاول مرة أخرى")).toBe("bad");
    expect(view.state("")).toBe("");
    expect(view.seconds("⏱ 7 ث")).toBe(7);
  });

  it("keeps the ids game.js drives and is wired into the shell", () => {
    for (const id of ["cp-disp", "cp-err", "cp-timer", "cp-cancel"])
      expect(html).toContain(`id="${id}"`);
    expect(html.match(/data-k="\d"/g)?.length).toBe(10);
    expect(html).toContain('<script src="game/code-pad.js"></script>');
    expect(sw).toContain('"./game/code-pad.js"');
    expect(prep).toContain("s|game/code-pad.js|game/code-pad.js?v=$V|g");
  });

  it("uses touch-sized keys and a two-column layout on short screens", () => {
    expect(css).toMatch(/min-height: 44px/);
    expect(css).toMatch(
      /@media \(max-height: 500px\)[\s\S]*grid-template-columns: minmax\(0, 1fr\) auto/,
    );
  });
});
