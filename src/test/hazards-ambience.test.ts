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
    expect(hz).toContain("Math.min(score, SWEEP.MISS)");
    // ثلاثة خصومات فقط: فوات المخالفة، وغرامة المفتش، وفوات مخالفة في جولة التفتيش — لا خصم على النقر الخاطئ
    expect(hz.match(/score -=/g)).toHaveLength(3);
  });

  it("checks the tap before the pickup click and only while the game runs", () => {
    expect(hz).toContain('window.addEventListener("pointerdown", onPointer, true)');
    expect(hz).toMatch(/if \(!H\.cur \|\| busy\(\)/);
  });

  it("shows its chip in the notice lane", () => {
    expect(lane).toContain('{ sel: "#hazard-chip" }');
  });
});

describe("pre-shift safety walk", () => {
  const NEW = [
    "dgmix",
    "nolabel",
    "lithium",
    "caopax",
    "forks",
    "brokenpallet",
    "nonet",
    "jack",
    "exit",
    "panel",
    "heater",
    "cable",
    "knife",
    "ppe",
    "reefer",
  ];

  it("adds fifteen new violations, each with an Arabic and English lesson and a short name", () => {
    for (const k of NEW) expect(hz, k).toContain("    " + k + ": {");
    expect(hz.match(/\bar: "/g)!.length).toBeGreaterThanOrEqual(21);
    expect(hz.match(/\ben: "/g)!.length).toBeGreaterThanOrEqual(21);
    expect(hz.split("short: [").length - 1).toBeGreaterThanOrEqual(21);
  });

  it("uses the agreed rules: 5 random different violations, 60s, +100 for all, −10 per miss", () => {
    expect(hz).toContain(
      "const SWEEP = { N: 5, DUR: 60, HINT: 40, MISS: 10, ALL: 100, REVEAL: 4, LOW: 10 };",
    );
    expect(hz).toContain("const kinds = shuffle(ORDER.slice())"); // كل نوع مرة واحدة فقط في الجولة
  });

  it("does not count against the shift: belt, parcels, rush, clock and the small fire wait", () => {
    expect(game).toContain("const sweepOn = () => !!(window.Hazards && Hazards.sweeping);");
    expect(game).toContain("const beltSpeed=()=> sweepOn() ? 0 :");
    expect(game).toMatch(/!sweepOn\(\) && !\(window\.SmallFire && SmallFire\.clockFrozen/);
    expect(game).toContain(
      "!STUDY.on && !sweepOn() && !jam.active && !(window.SmallFire && SmallFire.active)){",
    );
    expect(game).toContain("!jam.active && !sweepOn()){\nrushT -= dt;");
    expect(game).toContain("!sweepOn() && (stage>=3 || demo.truck)) updateTruck(dt);");
    expect(game).toContain("if(stage===1 && !sweepOn()){");
    const fire = readFileSync("public/game/small-fire.js", "utf8");
    expect(fire).toContain("if (!(window.Hazards && Hazards.sweeping)) F.clock += dt;");
  });

  it("puts FOD and some easy-to-see violations in unusual spots", () => {
    expect(hz).toContain("    fod: {");
    expect(hz).toContain('lane: "hidden",');
    expect(hz).toContain("const HIDE_CHANCE = 0.6;");
    for (const k of [
      "stack",
      "walkway",
      "brokenpallet",
      "jack",
      "knife",
      "ppe",
      "nolabel",
      "cable",
    ]) {
      expect(hz, k).toContain("    " + k + ": {\n      hide: true,");
    }
  });

  it("parks the forklift in front of the freezer room; parking it in its bay gives +50 and a bulletin", () => {
    expect(game).toContain(
      "const FKB = { on: true, spot: { x: FRZ.x, z: FRZ.zFront + 1.25 }, reward: 50",
    );
    expect(game).toContain("fkbPark();");
    expect(game).toContain("if(!FD.unlocked && !FKB.on){ cardsOpen(); return; }");
    expect(game).toContain("fkbCheck();\n}");
    expect(game).toContain("ExtClear.bulletin({");
    const ext = readFileSync("public/game/ext-clear.js", "utf8");
    expect(ext).toContain("bulletin: (o) => warn(o),");
  });

  it("lets the player skip the walk with no penalty", () => {
    expect(hz).toContain('if (SW.on) finishSweep("skip");');
    expect(hz).toContain('if (why === "skip") missed.forEach(drop);');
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
      "Hazards.sweeping",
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

describe("forklift lesson and bulletin freeze (v269)", () => {
  const g = readFileSync("public/game/game.js", "utf8");
  it("shows no lesson message on mounting; only after the forklift was really moved", () => {
    expect(g).not.toContain("انقل الرافعة وأوقفها");
    expect(g).toContain("FD.mountAt = performance.now();");
    expect(g).toContain("performance.now() - (FD.mountAt || 0) < 600");
    expect(g).toContain(
      "Math.hypot(fk.position.x - FKB.spot.x, fk.position.z - FKB.spot.z) < 1.5) return;",
    );
  });
  it("the player stands still (idle) while a safety bulletin is open", () => {
    expect(g).toContain("if(window.ExtClear && ExtClear.frozen && ExtClear.frozen()) animVel = 0;");
  });
});

describe("sweep variety: fewer parcels, animals, muster point, red countdown (v270)", () => {
  const h = readFileSync("public/game/hazards.js", "utf8");
  const g = readFileSync("public/game/game.js", "utf8");
  it("caps parcel violations at two per walk and weights the new kinds", () => {
    expect(h).toContain("const PARCEL_MAX = 2;");
    expect(h).toContain("if (PARCEL[kind] && parcels >= PARCEL_MAX) continue;");
    expect(h).toContain("const WEIGHT = { avi: 2, stray: 2, muster: 1.5, dgmix: 1.5 };");
  });
  it("adds a misplaced AVI kennel, a sitting stray cat/dog and a blocked muster point", () => {
    for (const k of ["avi: {", "stray: {", "muster: {"]) expect(h).toContain(k);
    expect(h).toContain("/Sit$/.test(c.name)");
    expect(h).toContain('const MUSTER = { id: "muster", x: 31, z: 3.2 };');
  });
  it("hides the incompatible DG pair inside one of the three DG containers or the muster point", () => {
    expect(h).toContain(
      'const DG_ZONES = [{ id: "dg1", x: 9.5 }, { id: "dg2", x: 14.1 }, { id: "dg3", x: 18.7 }];',
    );
    expect(h).toContain('lane: "dg",');
  });
  it("turns the walk timer and the shift clock red with a tick in the last 10 seconds", () => {
    expect(h).toContain('snd(left <= 5 ? "crit" : "warn");');
    expect(h).toContain('class="sw-low"');
    expect(g).toContain("$('tmbox').classList.toggle('crit', time > 0 && time <= 10);");
    expect(g).toContain("snd(ts <= 5 ? 'crit' : 'warn');");
  });
});
