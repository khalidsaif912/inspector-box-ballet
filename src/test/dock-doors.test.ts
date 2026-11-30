import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/* المفتش والرافعة والموظف يدخلون ويخرجون من بابين حقيقيين في الجدارين الجانبيين، لا من الجدار. */
const game = readFileSync("public/game/game.js", "utf8");
const doors = readFileSync("public/game/dock-doors.js", "utf8");
const staff = readFileSync("public/game/ambient-staff.js", "utf8");
const html = readFileSync("public/game.html", "utf8");
const sw = readFileSync("public/sw.js", "utf8");
const prep = readFileSync("scripts/prepare-site.sh", "utf8");

describe("side entrance doors", () => {
  it("cuts a real opening in both side walls instead of one solid wall", () => {
    expect(game).toContain("const DOCK = { z: 6, w: 4.8, h: 5.6 };");
    expect(game).not.toContain("mkWall(0.6, 11, 44, -35, 5.5, 2);");
    expect(game).not.toContain("mkWall(0.6, 11, 44, 35, 5.5, 2);");
  });

  it("brings the inspector in from outside and lets him leave only through the door ahead", () => {
    expect(game).toContain("I_.x = -INSP_DOOR_X * I_.dir;");
    expect(game).toContain(
      "Math.abs(I_.x) >= INSP_DOOR_X && Math.sign(I_.x) === Math.sign(I_.dir)",
    );
    expect(game).not.toContain("I_.x = -INSP_SAFE.maxX * I_.dir");
  });

  it("routes the clerk through the doors", () => {
    expect(staff).toContain("x: -dir * DOOR_IN, z: dz, via: true");
    expect(staff).toContain("x: dir * OUTSIDE_X, z: dz, exit: true");
  });

  it("opens for the inspector, the reckless forklift and the clerk", () => {
    for (const who of ["inspector.active", "truckState.active", "AmbientStaff.state"])
      expect(doors).toContain(who);
  });

  it("is loaded, cached offline and versioned on publish", () => {
    expect(html).toContain('<script src="game/dock-doors.js"></script>');
    expect(sw).toContain('"./game/dock-doors.js"');
    expect(prep).toContain("game/dock-doors.js?v=$V");
  });
});
