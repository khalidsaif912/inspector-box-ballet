import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/* الطرود تخرج من نفق «وارد» وتدخل نفق «إلى الطائرة» بدل الظهور والاختفاء فجأة على الحزام.
   النفقان مرئيات فقط: نقطة الولادة ونقطة النهاية في منطق اللعبة لم تتغيرا. */
const tun = readFileSync("public/game/belt-tunnels.js", "utf8");
const game = readFileSync("public/game/game.js", "utf8");
const rules = readFileSync("public/game/game-rules.js", "utf8");
const html = readFileSync("public/game.html", "utf8");
const sw = readFileSync("public/sw.js", "utf8");
const prep = readFileSync("scripts/prepare-site.sh", "utf8");

describe("belt end tunnels", () => {
  it("keeps the spawn and the end of the belt where the game logic expects them", () => {
    expect(rules).toContain("const BELT_SPAWN = { x: -22.5,");
    expect(game).toContain("if(it.m.position.x > 23.5){");
  });

  it("hides a fresh parcel inside the inbound tunnel and a leaving one inside the outbound tunnel", () => {
    const m = tun.match(/MOUTH = \{ L: (-?[\d.]+), R: (-?[\d.]+) \}/)!;
    const half = 1.35 / 2;
    expect(-22.5 + half).toBeLessThanOrEqual(Number(m[1])); // كله خلف ستارة الوارد عند الولادة
    expect(23.5 - half).toBeGreaterThanOrEqual(Number(m[2])); // كله داخل نفق التحميل عند الإزالة
  });

  it("replaces the old solid end blocks", () => {
    expect(game).not.toContain("B(2.6, 3.8, 3.6, 0x324454, -25.8, 1.9, 12, S, 0.4, 0.4);");
  });

  it("is loaded, cached offline and versioned on publish", () => {
    expect(html).toContain('<script src="game/belt-tunnels.js"></script>');
    expect(sw).toContain('"./game/belt-tunnels.js"');
    expect(prep).toContain("game/belt-tunnels.js?v=$V");
  });
});
