import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

/* الحريق الصغير: +20 لحمل الطفاية، +50 للإخماد، −50 إن أطفأه الموظف المتجول بعد 15 ث بلا استجابة */
const src = readFileSync("public/game/small-fire.js", "utf8");
const staff = readFileSync("public/game/ambient-staff.js", "utf8");
const hazards = readFileSync("public/game/hazards.js", "utf8");
const game = readFileSync("public/game/game.js", "utf8");
const html = readFileSync("public/game.html", "utf8");
const sw = readFileSync("public/sw.js", "utf8");
const prep = readFileSync("scripts/prepare-site.sh", "utf8");
const rules = readFileSync("public/game/game-rules.js", "utf8");
const report = readFileSync("public/game/shift-report.js", "utf8");

type St = {
  on: boolean;
  out?: boolean;
  t: number;
  taken?: boolean;
  clerkCalled?: boolean;
  by?: string | null;
};
type Rules = {
  RULES: {
    TAKE_PTS: number;
    PUT_OUT_PTS: number;
    CLERK_FINE: number;
    IDLE_LIMIT: number;
    TOTAL_LIMIT: number;
    POS: { x: number; z: number };
  };
  decide: (s: St) => string;
  outcome: (s: St) => number;
};
const ctx: { module: { exports: unknown } } = { module: { exports: {} } };
runInNewContext(src, ctx);
const R = ctx.module.exports as Rules;

describe("small fire rules", () => {
  it("uses the points the user asked for", () => {
    expect(R.RULES.TAKE_PTS).toBe(20);
    expect(R.RULES.PUT_OUT_PTS).toBe(50);
    expect(R.RULES.CLERK_FINE).toBe(50);
    expect(R.RULES.IDLE_LIMIT).toBe(15);
    expect(R.RULES.POS).toEqual({ x: -32, z: -3 }); // المنصة الموجودة يسار غرفة التجميد
    expect(game).toContain("[[-32,-3],");
  });

  it("calls the clerk after 15 s without taking the extinguisher", () => {
    expect(R.decide({ on: true, t: 14.9 })).toBe("player");
    expect(R.decide({ on: true, t: 15 })).toBe("call-clerk");
    expect(R.decide({ on: true, t: 20, clerkCalled: true })).toBe("wait-clerk");
  });

  it("gives a player holding the extinguisher more time before the clerk comes", () => {
    expect(R.decide({ on: true, t: 19.9, taken: true })).toBe("player");
    expect(R.RULES.TOTAL_LIMIT).toBe(20);
    expect(R.decide({ on: true, t: R.RULES.TOTAL_LIMIT, taken: true })).toBe("call-clerk");
    expect(R.decide({ on: true, out: true, t: 50 })).toBe("none");
  });

  it("scores every outcome", () => {
    expect(R.outcome({ on: false, t: 0, taken: true, by: "player" })).toBe(70);
    expect(R.outcome({ on: false, t: 0, taken: false, by: "clerk" })).toBe(-50);
    expect(R.outcome({ on: false, t: 0, taken: true, by: "clerk" })).toBe(-30);
    expect(R.outcome({ on: false, t: 0, taken: false, by: "team" })).toBe(-50);
    expect(R.outcome({ on: false, t: 0, taken: true, by: "drill" })).toBe(20);
  });
});

describe("small fire wiring", () => {
  it("is loaded, cached and versioned", () => {
    expect(html).toContain('<script src="game/small-fire.js"></script>');
    expect(sw).toContain('"./game/small-fire.js"');
    expect(prep).toContain("s|game/small-fire.js|game/small-fire.js?v=$V|g");
  });

  it("hooks into the action button, loop, reset and fire-drill gate", () => {
    expect(game).toContain("if(window.SmallFire && SmallFire.act()) return;");
    expect(game).toContain("if(window.SmallFire) SmallFire.update(dt);");
    expect(game).toContain("if(window.SmallFire) SmallFire.reset();");
    expect(game).toMatch(/function fireSafe\(\)\{[\s\S]*?SmallFire\.active/);
  });

  it("lets the clerk respond and keeps hazards apart from the fire", () => {
    expect(staff).toContain("function respond(x, z, cb, opts)");
    expect(staff).toMatch(/respond,\s*\n\s*release,/);
    expect(hazards).toContain("extinguisher: () => extNode");
    expect(hazards).toContain("SmallFire.active");
  });

  it("draws attention: edge pointers to the fire and extinguisher, side glow and a beep", () => {
    expect(src).toContain('placePointer("fire"');
    expect(src).toContain('placePointer("ext"');
    expect(src).toContain('edgeEl.id = "sf-edge"');
    expect(readFileSync("public/game/fire-alert.css", "utf8")).toMatch(/#sf-edge\.strong\.left/);
  });

  it("stops the belt and parcel pickup until the fire is out (user's choice)", () => {
    expect(game).toContain("jam.active || (window.SmallFire && SmallFire.active)) ? 0");
    expect(game).toContain("!jam.active && !(window.SmallFire && SmallFire.active)){");
    expect(src).toContain("أطفئ الحريق أولاً");
  });

  it("explains a missed fire in the shift report", () => {
    expect(rules).toContain("smallfire:");
    expect(report).toContain("case 'smallfire':");
  });
});
