import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

/* فئة الجهاز: القرار خالص (بلا DOM) فيُختبر هنا؛ التطبيق على المُصيّر في game.js. */
const src = readFileSync("public/game/device-tier.js", "utf8");
const html = readFileSync("public/game.html", "utf8");
const sw = readFileSync("public/sw.js", "utf8");
const game = readFileSync("public/game/game.js", "utf8");

type Info = Partial<{
  gpu: string;
  mem: number;
  cores: number;
  mobile: boolean;
  saveData: boolean;
  forced: string | null;
  user: string | null;
  auto: string | null;
}>;
type Api = {
  gpuClass: (g: string) => string | null;
  pick: (i: Info) => string;
  lower: (t: string) => string | null;
  verdict: (avg: number, jitter: number) => string;
  settings: (t: string) => {
    antialias: boolean;
    shadows: boolean;
    dprCap: number;
    zoneLights: number;
  };
};
const ctx: { module: { exports: Api | Record<string, never> } } = { module: { exports: {} } };
runInNewContext(src, ctx);
const T = ctx.module.exports as Api;

describe("device tier", () => {
  it("classifies common phone GPUs", () => {
    expect(T.gpuClass("Mali-G52 MC2")).toBe("low");
    expect(T.gpuClass("Mali-G57 MC2")).toBe("mid");
    expect(T.gpuClass("Mali-G710 MC10")).toBe("high");
    expect(T.gpuClass("Adreno (TM) 610")).toBe("low");
    expect(T.gpuClass("Adreno (TM) 619")).toBe("mid");
    expect(T.gpuClass("Adreno (TM) 730")).toBe("high");
    expect(T.gpuClass("PowerVR Rogue GE8320")).toBe("low");
    expect(T.gpuClass("Apple GPU")).toBeNull();
    expect(T.gpuClass("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))")).toBe("low");
  });

  it("puts weak and mid phones below desktop", () => {
    expect(T.pick({ mobile: false, gpu: "ANGLE (NVIDIA GeForce RTX 3060)" })).toBe("high");
    expect(
      T.pick({ mobile: false, gpu: "ANGLE (Intel, Intel(R) HD Graphics 530 Direct3D11)", mem: 8 }),
    ).toBe("high");
    expect(T.pick({ mobile: false, gpu: "ANGLE (Google, Vulkan (SwiftShader Device))" })).toBe(
      "low",
    );
    expect(T.pick({ mobile: true, gpu: "Mali-G52", mem: 4, cores: 8 })).toBe("low");
    expect(T.pick({ mobile: true, gpu: "Adreno (TM) 619", mem: 6, cores: 8 })).toBe("mid");
    expect(T.pick({ mobile: true, gpu: "Adreno (TM) 740", mem: 8, cores: 8 })).toBe("high");
    expect(T.pick({ mobile: true, gpu: "Adreno (TM) 740", mem: 4, cores: 8 })).toBe("mid");
    expect(T.pick({ mobile: true, gpu: "", mem: 2, cores: 8 })).toBe("low");
    expect(T.pick({ mobile: true, gpu: "Apple GPU" })).toBe("mid");
  });

  it("honours the URL override, then the player's choice, and never starts above a recorded step-down", () => {
    expect(T.pick({ mobile: true, gpu: "Mali-G52", forced: "high", user: "low" })).toBe("high");
    expect(T.pick({ mobile: true, gpu: "Adreno (TM) 740", mem: 8, user: "low" })).toBe("low");
    expect(T.pick({ mobile: false, gpu: "RTX", auto: "mid" })).toBe("mid");
    expect(T.pick({ mobile: true, gpu: "Mali-G52", auto: "high" })).toBe("low");
    expect(T.pick({ mobile: false, forced: "bogus" })).toBe("high");
  });

  it("steps down one tier at a time and stops at low", () => {
    expect(T.lower("high")).toBe("mid");
    expect(T.lower("mid")).toBe("low");
    expect(T.lower("low")).toBeNull();
  });

  it("treats a steady 30 fps OS cap as fine but an erratic one as slow", () => {
    expect(T.verdict(1 / 30, 0.001)).toBe("ok");
    expect(T.verdict(1 / 30, 0.012)).toBe("slow");
    expect(T.verdict(1 / 20, 0.001)).toBe("slow");
    expect(T.verdict(1 / 60, 0.002)).toBe("fast");
  });

  it("sheds the expensive features on low", () => {
    const low = T.settings("low"),
      high = T.settings("high");
    expect(low.antialias).toBe(false);
    expect(low.shadows).toBe(false);
    expect(low.dprCap).toBe(1);
    expect(low.zoneLights).toBe(0);
    expect(high.shadows).toBe(true);
    expect(high.zoneLights).toBe(2);
  });

  it("loads before three.js and game.js and is cached offline", () => {
    const at = (s: string) => html.indexOf(s);
    expect(at('src="game/device-tier.js"')).toBeGreaterThan(0);
    expect(at('src="game/device-tier.js"')).toBeLessThan(at('src="game/game.js"'));
    expect(sw).toContain('"./game/device-tier.js"');
    expect(game).toContain("antialias:QS.antialias");
  });
});
