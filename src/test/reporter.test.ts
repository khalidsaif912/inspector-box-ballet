import { readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";

/* «الفتّان»: موظف قصير يصوّر ويرسل للإدارة على واتساب (شخصية ثانوية بلا نقاط) */
const src = readFileSync("public/game/reporter.js", "utf8");
const game = readFileSync("public/game/game.js", "utf8");
const html = readFileSync("public/game.html", "utf8");
const sw = readFileSync("public/sw.js", "utf8");
const prep = readFileSync("scripts/prepare-site.sh", "utf8");

const glbJson = (f: string) => {
  const b = readFileSync(f);
  const len = b.readUInt32LE(12);
  return JSON.parse(b.subarray(20, 20 + len).toString("utf8")) as {
    animations?: { name: string }[];
    extensionsUsed?: string[];
  };
};

describe("reporter character", () => {
  it("ships desktop and mobile models with the six Meshy clips and no mesh quantization", () => {
    for (const f of ["public/game/models/reporter.glb", "public/game/models/reporter-mobile.glb"]) {
      const j = glbJson(f);
      const names = (j.animations || []).map((a) => a.name).sort();
      expect(names).toEqual([
        "Idle_3",
        "Phone_Conversation",
        "Running",
        "Texting_Walk",
        "Walking",
        "Walking_with_Phone",
      ]);
      expect(j.extensionsUsed || []).not.toContain("KHR_mesh_quantization");
    }
    expect(statSync("public/game/models/reporter-mobile.glb").size).toBeLessThan(4_000_000);
  });

  it("is shorter than the other staff and never changes the score", () => {
    const h = Number(/const H = ([\d.]+);/.exec(src)?.[1]);
    expect(h).toBeGreaterThan(2);
    expect(h).toBeLessThan(3.15);
    expect(src).not.toMatch(/score\s*[-+]?=/);
  });

  it("films a story and sends a WhatsApp message to management", () => {
    expect(src).toContain('MsgFeed.push(html, "#25D366"');
    for (const k of ["fire", "hazard", "jam", "idle", "player", "beaten"])
      expect(src).toContain(k + ": [");
  });

  it("uses the side doors and yields instead of walking into other characters", () => {
    expect(readFileSync("public/game/dock-doors.js", "utf8")).toContain(
      "window.Reporter && Reporter.state",
    );
    expect(src).toContain("function blocker(ctx, follow)");
    expect(src).toContain("AmbientStaff.state");
  });

  it("is loaded, updated, reset and cached", () => {
    expect(html).toContain('<script src="game/reporter.js"></script>');
    expect(game).toContain("if(window.Reporter) Reporter.update(liveDt,"); // يكمل حركته أثناء أسئلة المفتش
    expect(game).toContain("if(window.Reporter) Reporter.reset();");
    expect(game).toContain(
      "'game/models/reporter-mobile.glb' : 'game/models/reporter.glb') + '?v=' + REPORTER_V",
    );
    expect(sw).toContain('"./game/models/reporter-mobile.glb?v=1"');
    expect(sw).toContain('"./game/reporter.js"');
    expect(prep).toContain("s|game/reporter.js|game/reporter.js?v=$V|g");
  });
});
