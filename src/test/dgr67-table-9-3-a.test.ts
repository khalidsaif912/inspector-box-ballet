import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

/*
 * IATA DGR 67th Edition (2026), Table 9.3.A — Segregation of Packages (9.3.2), p. 806.
 * Transcribed cell by cell from a photo of the printed page on 29 Nov 2026.
 * An "x" means the two hazard labels must be segregated. The table is symmetric.
 * Note 2: Division 1.4S and Classes 6, 7 and 9 (other than lithium and sodium ion batteries)
 * are not in the table and need no segregation from other classes.
 * The 68th edition (1 Jan 2027) changes explosives segregation by compatibility group: re-check row 1.
 */
const OFFICIAL: Record<string, string[]> = {
  "1": ["2.1", "2.2", "2.3", "3", "4.1", "4.2", "4.3", "5.1", "5.2", "8", "9Li"],
  "2.1": ["1", "9Li"],
  "2.2": ["1"],
  "2.3": ["1"],
  "3": ["1", "5.1", "9Li"],
  "4.1": ["1", "9Li"],
  "4.2": ["1", "5.1"],
  "4.3": ["1", "8"],
  "5.1": ["1", "3", "4.2", "9Li"],
  "5.2": ["1"],
  "8": ["1", "4.3"],
  "9Li": ["1", "2.1", "3", "4.1", "5.1"],
};
const NOT_IN_TABLE = ["1.4S", "6.1", "6.2", "7", "9"];

const context: Record<string, unknown> = {};
runInNewContext(readFileSync("public/game/game-rules.js", "utf8"), context);
const rules = context["WarehouseRules"] as { conflict(a: object, b: object): boolean };

// الفئة 1 في اللعبة هي 1.3G، و9Li هي بطاريات الليثيوم RLI
const item = (k: string) =>
  k === "1"
    ? { div: "1.3G", imp: "RGX" }
    : k === "9Li"
      ? { div: "9", imp: "RLI" }
      : { div: k, imp: "X" + k };

describe("Table 9.3.A, DGR 67th edition (2026)", () => {
  const keys = Object.keys(OFFICIAL);

  it("transcription is symmetric", () => {
    for (const a of keys) for (const b of OFFICIAL[a]!) expect(OFFICIAL[b]!).toContain(a);
  });

  it("game rules match every cell of the official table", () => {
    for (const a of keys)
      for (const b of keys) {
        if (a === b) continue;
        expect([a, b, rules.conflict(item(a), item(b))]).toEqual([a, b, OFFICIAL[a]!.includes(b)]);
      }
  });

  it("classes outside the table (note 2) are never segregated", () => {
    for (const x of NOT_IN_TABLE)
      for (const k of keys.concat(NOT_IN_TABLE)) {
        if (x === k) continue;
        const a =
          x === "1.4S"
            ? { div: "1.4S", imp: "RXS" }
            : x === "9"
              ? { div: "9", imp: "RMD" }
              : { div: x, imp: "X" + x };
        expect([x, k, rules.conflict(a, item(k))]).toEqual([x, k, false]);
      }
  });
});
