import { existsSync, readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";

/* الموظف المتجول بالدفتر دور ثانوي فقط: لا نقاط، لا كلام، ولا يغيّر منطق اللعبة.
   هذا الاختبار يحرس حدوده: ملف منفصل، ثلاث نقاط ربط في game.js، ونماذج بلا ضغط كمّي (يُطيّر الشخصيات في r128). */
const staff = readFileSync("public/game/ambient-staff.js", "utf8");
const game = readFileSync("public/game/game.js", "utf8");
const html = readFileSync("public/game.html", "utf8");
const sw = readFileSync("public/sw.js", "utf8");
const prep = readFileSync("scripts/prepare-site.sh", "utf8");

describe("ambient clerk", () => {
  it("is a separate module loaded after the game and cached offline", () => {
    expect(html).toContain('<script src="game/ambient-staff.js"></script>');
    expect(html.indexOf("ambient-staff.js")).toBeGreaterThan(html.indexOf("game/game.js"));
    expect(sw).toContain('"./game/ambient-staff.js"');
    expect(sw).toMatch(/clerk-mobile\.glb\?v=\d+/);
    expect(prep).toContain("game/ambient-staff.js?v=$V");
  });

  // state للقراءة فقط: الرافعة المتهورة وتباعد الموظفين (spreadCrew) يحتاجان موضعه
  it("hooks into the game only through load, update, reset and the read-only state", () => {
    expect([...new Set(game.match(/AmbientStaff\.\w+/g))].sort()).toEqual([
      "AmbientStaff.load",
      "AmbientStaff.reset",
      "AmbientStaff.state",
      "AmbientStaff.update",
    ]);
    expect(game).toMatch(/clerk(-mobile)?\.glb'\) \+ '\?v=' \+ CLERK_V/);
  });

  it("never touches score, speech or game state", () => {
    for (const bad of ["score", "toast(", "addPts", "speak", "evt.", "inspector.active ="]) {
      expect(staff, bad).not.toContain(bad);
    }
  });

  it("ships models without mesh quantization", () => {
    for (const f of ["public/game/models/clerk.glb", "public/game/models/clerk-mobile.glb"]) {
      expect(existsSync(f), f).toBe(true);
      expect(statSync(f).size).toBeLessThan(8 * 1024 * 1024);
      const buf = readFileSync(f);
      const len = buf.readUInt32LE(12);
      const json = buf.subarray(20, 20 + len).toString("utf8");
      expect(json, f).not.toContain("KHR_mesh_quantization");
      for (const clip of [
        "Walking",
        "Texting_Walk",
        "Idle_3",
        "Listening_Gesture",
        "Agree_Gesture",
      ]) {
        expect(json, f + " " + clip).toContain('"' + clip + '"');
      }
    }
  });
});
