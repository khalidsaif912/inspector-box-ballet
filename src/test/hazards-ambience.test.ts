import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/* «اكتشف المخالفة» ولمسات الحيوية: وحدتان منفصلتان تتصلان بـ game.js بنقطتين فقط (update و reset). */
const hz = readFileSync("public/game/hazards.js", "utf8");
const amb = readFileSync("public/game/ambience.js", "utf8");
const game = readFileSync("public/game/game.js", "utf8");
const html = readFileSync("public/game.html", "utf8");
const sw = readFileSync("public/sw.js", "utf8");
const prep = readFileSync("scripts/prepare-site.sh", "utf8");
const lane = readFileSync("public/game/notice-lane.js", "utf8");

describe("spot the violation", () => {
  it("uses the agreed rules: every 45–60s, 20s to find, +50 / −20", () => {
    expect(hz).toContain("const EVERY = [45, 60];");
    expect(hz).toContain("const LIFE = 20;");
    expect(hz).toContain("const REWARD = 50;");
    expect(hz).toContain("const MISS = 20;");
  });

  it("offers six natural violation types with an Arabic and English lesson", () => {
    for (const k of ["stack", "upside", "spill", "leak", "walkway", "ext"]) {
      expect(hz, k).toMatch(new RegExp("\\b" + k + ": \\{"));
    }
    expect(hz.match(/\bar: "/g)!.length).toBeGreaterThanOrEqual(6);
    expect(hz.match(/\ben: "/g)!.length).toBeGreaterThanOrEqual(6);
  });

  it("never deducts more than the player has and does not punish wrong taps", () => {
    expect(hz).toContain("Math.min(score, MISS)");
    expect(hz).toContain("Math.min(score, INSP_FINE)");
    // خصمان فقط: فوات المخالفة، وغرامة المفتش — لا خصم على النقر الخاطئ
    expect(hz.match(/score -=/g)).toHaveLength(2);
  });

  it("checks the tap before the pickup click and only while the game runs", () => {
    expect(hz).toContain('window.addEventListener("pointerdown", onPointer, true)');
    expect(hz).toMatch(/if \(!H\.cur \|\| busy\(\)/);
  });

  it("shows its chip in the notice lane", () => {
    expect(lane).toContain('{ sel: "#hazard-chip" }');
  });
});

describe("inspector and clerk react to violations", () => {
  it("the inspector warns on the first violation of the shift and fines 20 from the second", () => {
    expect(hz).toContain("const INSP_FINE = 20;");
    expect(hz).toMatch(/if \(H\.inspSeen < 2\)/);
    expect(game).toContain("I_.state === 'hazard'");
  });
  it("the clerk stops and shakes his head once per violation", () => {
    const staff = readFileSync("public/game/ambient-staff.js", "utf8");
    expect(staff).toContain("hz.clerk = true;");
    expect(staff).toContain('S.state === "react" && S.head');
  });
});

describe("ambience", () => {
  it("only recolours lights so the blackout event can still dim intensities", () => {
    expect(amb).not.toMatch(/\.intensity\s*=/);
    expect(amb).toContain("sun.color");
  });

  it("routes its sounds through the ambience volume channel", () => {
    expect(amb).toContain("ambNode.master");
    expect(amb).not.toContain("actx.destination");
  });
});

describe("wiring", () => {
  it("loads both modules after the game, cached offline and versioned on publish", () => {
    for (const f of ["hazards.js", "ambience.js"]) {
      expect(html).toContain('<script src="game/' + f + '"></script>');
      expect(html.indexOf(f)).toBeGreaterThan(html.indexOf("game/game.js"));
      expect(sw).toContain('"./game/' + f + '"');
      expect(prep).toContain("game/" + f + "?v=$V");
    }
  });

  it("hooks into the game loop and shift reset only", () => {
    expect([...new Set(game.match(/Hazards\.\w+/g))].sort()).toEqual([
      "Hazards.act",
      "Hazards.inspectorSaw",
      "Hazards.near",
      "Hazards.reset",
      "Hazards.update",
    ]);
    // Ambience.cover: day/night of the warehouse behind the cover only (never during a shift)
    expect([...new Set(game.match(/Ambience\.\w+/g))].sort()).toEqual([
      "Ambience.cover",
      "Ambience.reset",
      "Ambience.update",
    ]);
  });
});
