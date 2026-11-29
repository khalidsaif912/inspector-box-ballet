import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

type Piece = {
  id: string;
  imp: string;
  div: string;
  kind: string;
  cao: boolean;
  sp?: string | undefined;
};
type Check = {
  ok: boolean;
  pairs: { a: number; b: number; why: string }[];
  caoLoaded: string[];
  wrongOff: string[];
  missing: string[];
  caoLeft: string[];
};
type Uld = {
  CELLS: number;
  reward: number;
  maxRatio: number;
  minClashes: number;
  neighbors(i: number): number[];
  clash(a: Partial<Piece>, b: Partial<Piece>): string;
  countSolutions(pieces: Partial<Piece>[], cap?: number): number;
  arrangements(k: number): number;
  arrangementsOf(pieces: Partial<Piece>[]): number;
  clashCount(pieces: Partial<Piece>[]): number;
  build(rng?: () => number): { pieces: Piece[]; solutions: number };
  pools(): { allowed: Piece[]; special: Piece[]; cao: Piece[] };
  check(pieces: Piece[], board: (string | null)[], offload: string[]): Check;
  locked: boolean;
  hintCost: number;
  maxHints: number;
  solveCost: number;
  solve(pieces: Piece[], keep?: Record<string, number>): (string | null)[] | null;
  hint(
    pieces: Piece[],
    board: (string | null)[],
    offload: string[],
  ): { kind: string; id: string; to: number | string; why?: string; other?: string | null } | null;
};

const context: Record<string, unknown> = {};
runInNewContext(readFileSync("public/game/game-rules.js", "utf8"), context);
const rules = context["WarehouseRules"] as { uld: Uld; cao: { codes: string[] } };
const u = rules.uld;

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

// يجد حلاً فعلياً بالبحث الكامل (للتأكد من أن check يقبله)
function solve(load: Piece[]): (string | null)[] | null {
  const board: (Piece | null)[] = new Array(9).fill(null);
  const used = new Array(load.length).fill(false);
  const go = (i: number, blanks: number): boolean => {
    if (i === 9) return true;
    if (blanks > 0 && go(i + 1, blanks - 1)) return true;
    for (let j = 0; j < load.length; j++) {
      if (used[j]) continue;
      const p = load[j]!;
      if (i % 3 > 0 && board[i - 1] && u.clash(board[i - 1]!, p)) continue;
      if (i >= 3 && board[i - 3] && u.clash(board[i - 3]!, p)) continue;
      used[j] = true;
      board[i] = p;
      if (go(i + 1, blanks)) return true;
      board[i] = null;
      used[j] = false;
    }
    return false;
  };
  return go(0, 9 - load.length) ? board.map((p) => (p ? p.id : null)) : null;
}

describe("ULD load-plan puzzle (200 points)", () => {
  it("is worth 200 points", () => {
    expect(u.reward).toBe(200);
  });

  it("uses side neighbours only (no diagonals)", () => {
    expect(u.neighbors(4).sort()).toEqual([1, 3, 5, 7]);
    expect(u.neighbors(0).sort()).toEqual([1, 3]);
  });

  it("applies IATA, food and live-animal separation", () => {
    expect(u.clash({ imp: "RFL", div: "3" }, { imp: "ROX", div: "5.1" })).toBe("iata");
    expect(u.clash({ imp: "RGX", div: "1.3G" }, { imp: "RFG", div: "2.1" })).toBe("iata");
    expect(u.clash({ imp: "EAT", div: "" }, { imp: "RPB", div: "6.1" })).toBe("toxic");
    expect(u.clash({ imp: "AVI", div: "" }, { imp: "ICE", div: "9" })).toBe("ice");
    expect(u.clash({ imp: "AVI", div: "" }, { imp: "RMD", div: "9" })).toBe("");
    expect(u.clash({ imp: "RGX", div: "1.3G" }, { imp: "RPB", div: "6.1" })).toBe("");
  });

  it("follows the special-cargo stowage table (HUM, food, animals, eggs, film)", () => {
    const c = (a: string, b: string, sa?: string, sb?: string) =>
      u.clash({ imp: a, div: "", sp: sa }, { imp: b, div: "", sp: sb });
    // الرفات البشري بعيداً عن الأغذية بكل أنواعها وعن الحيوانات الحية
    for (const f of ["EAT", "PEM", "PEP", "PES"]) {
      expect(c("HUM", f)).toBe("hum");
      expect(u.clash({ imp: f, div: "" }, { imp: "RIS", div: "6.2" })).toBe("toxic");
    }
    expect(c("HUM", "AVI", undefined, "dog")).toBe("hum");
    // الحيوانات الحية: متر عن الأغذية، القطط والكلاب لا يرى بعضها بعضاً، وحيوانات المختبر وحدها
    expect(c("AVI", "PEP", "bird")).toBe("avi-food");
    expect(c("AVI", "AVI", "cat", "dog")).toBe("avi-pets");
    expect(c("AVI", "AVI", "lab", "fish")).toBe("avi-lab");
    expect(c("AVI", "AVI", "bird", "fish")).toBe("");
    // جدول الطيران العُماني: البيض المخصب X مع الثلج الجاف و4 مع المشع، ولا شيء مع السموم أو RCL
    expect(u.clash({ imp: "HEG", div: "" }, { imp: "ICE", div: "9" })).toBe("ice");
    expect(u.clash({ imp: "HEG", div: "" }, { imp: "RRY", div: "7" })).toBe("rry");
    expect(u.clash({ imp: "HEG", div: "" }, { imp: "RPB", div: "6.1" })).toBe("");
    expect(u.clash({ imp: "HEG", div: "" }, { imp: "RCL", div: "2.2" })).toBe("");
    expect(u.clash({ imp: "AVI", div: "", sp: "dog" }, { imp: "RCL", div: "2.2" })).toBe("rcl");
    // الأفلام غير المحمضة بعيداً عن المشع (ملاحظة 3)، والأعضاء LHO خارج الجدول
    expect(u.clash({ imp: "FIL", div: "" }, { imp: "RRY", div: "7" })).toBe("rry");
    expect(u.clash({ imp: "LHO", div: "" }, { imp: "RRY", div: "7" })).toBe("");
    // البضائع الخاصة غير الخطرة لا تتعارض مع المتفجرات، أما السوائل المبرّدة 2.2 فتتعارض
    expect(c("VAL", "RGX")).toBe("");
    expect(u.clash({ imp: "RCL", div: "2.2" }, { imp: "RGX", div: "1.3G" })).toBe("iata");
  });

  it("uses only the classes listed in Table 9.3.A (DGR 67)", () => {
    // الجدول: 1 عدا 1.4S، 2.1، 2.2، 2.3، 3، 4.1، 4.2، 4.3، 5.1، 5.2، 8، و9 لبطاريات الليثيوم فقط
    const inTable = new Set([
      "RGX",
      "RFG",
      "RNG",
      "RPG",
      "RFL",
      "RFS",
      "RSC",
      "RFW",
      "ROX",
      "ROP",
      "RCM",
      "RLI",
    ]);
    const pools = u.pools();
    expect(pools.special).toHaveLength(0);
    for (const p of pools.allowed.concat(pools.cao)) expect(inTable.has(p.imp)).toBe(true);
    // خارج الجدول (الملاحظة 2) وغير الخطرة: لا تظهر أبداً
    const banned = [
      "RXS",
      "RPB",
      "RIS",
      "RRY",
      "RMD",
      "ICE",
      "RCL",
      "HUM",
      "EAT",
      "PEM",
      "PEP",
      "PES",
      "AVI",
      "HEG",
      "FIL",
      "LHO",
      "PEF",
      "PIL",
      "VAL",
    ];
    for (let seed = 1; seed <= 60; seed++)
      for (const p of u.build(seeded(seed)).pieces) expect(banned).not.toContain(p.imp);
  });

  it("off-loads explosives other than 1.4S from the passenger flight (DGR 9.3.2.2.1)", () => {
    const cao = u.pools().cao.map((p) => p.imp);
    expect(cao).toContain("RGX");
    expect(u.pools().allowed.map((p) => p.imp)).not.toContain("RGX");
  });

  it("always builds 9 shipments with 1–2 CAO, solvable but hard", () => {
    for (let seed = 1; seed <= 60; seed++) {
      const { pieces, solutions } = u.build(seeded(seed));
      expect(pieces).toHaveLength(9);
      const cao = pieces.filter((p) => p.cao);
      expect(cao.length).toBeGreaterThanOrEqual(1);
      expect(cao.length).toBeLessThanOrEqual(2);
      const caoOnPax = (p: Piece) => rules.cao.codes.includes(p.imp) || /^1(?!\.4S$)/.test(p.div);
      cao.forEach((p) => expect(caoOnPax(p)).toBe(true));
      const load = pieces.filter((p) => !p.cao);
      load.forEach((p) => expect(caoOnPax(p)).toBe(false));
      // الطرود من نفس الفئة قد تتكرر (حتى 3) — النسبة تُحسب على الترتيبات المختلفة فعلاً
      const n: Record<string, number> = {};
      load.forEach((p) => (n[p.imp] = (n[p.imp] || 0) + 1));
      Object.values(n).forEach((k) => expect(k).toBeLessThanOrEqual(3));
      expect(solutions).toBeGreaterThan(0);
      expect(solutions / u.arrangementsOf(load)).toBeLessThanOrEqual(u.maxRatio);
      expect(u.clashCount(load)).toBeGreaterThanOrEqual(u.minClashes);
    }
  });

  it("accepts a real solution and rejects every kind of mistake", () => {
    const { pieces } = u.build(seeded(7));
    const load = pieces.filter((p) => !p.cao);
    const off = pieces.filter((p) => p.cao).map((p) => p.id);
    const board = solve(load)!;
    expect(board).not.toBeNull();
    expect(u.check(pieces, board, off).ok).toBe(true);

    // CAO لم يُنزَّل
    const notOff = u.check(pieces, board, []);
    expect(notOff.ok).toBe(false);
    expect(notOff.caoLeft).toHaveLength(off.length);

    // تنزيل شحنة مسموحة بدل تحميلها
    const firstLoaded = board.find(Boolean)!;
    const b2 = board.map((id) => (id === firstLoaded ? null : id));
    const wrong = u.check(pieces, b2, off.concat(firstLoaded));
    expect(wrong.wrongOff).toEqual([firstLoaded]);

    // CAO محمّل على المنصة
    const blank = board.indexOf(null);
    if (blank >= 0) {
      const b3 = board.slice();
      b3[blank] = off[0]!;
      expect(u.check(pieces, b3, off.slice(1)).caoLoaded).toEqual([off[0]]);
    }
  });

  it("reports adjacent forbidden pairs", () => {
    const pieces: Piece[] = [
      { id: "A", imp: "RFL", div: "3", kind: "dg", cao: false },
      { id: "B", imp: "ROX", div: "5.1", kind: "dg", cao: false },
    ];
    const side = u.check(pieces, ["A", "B", null, null, null, null, null, null, null], []);
    expect(side.pairs).toEqual([{ a: 0, b: 1, why: "iata" }]);
    const diagonal = u.check(pieces, ["A", null, null, null, "B", null, null, null, null], []);
    expect(diagonal.ok).toBe(true);
  });

  it("costs 50 per hint (3 hints) and 100 for the full solution", () => {
    expect(u.hintCost).toBe(50);
    expect(u.maxHints).toBe(3);
    expect(u.solveCost).toBe(100);
  });

  it("solve() always returns a plan that check() accepts", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { pieces } = u.build(seeded(seed));
      const board = u.solve(pieces)!;
      expect(board).not.toBeNull();
      const off = pieces.filter((p) => p.cao).map((p) => p.id);
      expect(u.check(pieces, board, off).ok).toBe(true);
    }
  });

  it("hints point at the first real mistake, then build the plan step by step", () => {
    const { pieces } = u.build(seeded(11));
    const cao = pieces.find((p) => p.cao)!;
    const load = pieces.filter((p) => !p.cao);
    const empty: (string | null)[] = new Array(9).fill(null);

    const b1 = empty.slice();
    b1[0] = cao.id;
    expect(u.hint(pieces, b1, [])).toMatchObject({ kind: "cao-loaded", id: cao.id, to: "off" });
    expect(u.hint(pieces, empty, [load[0]!.id])).toMatchObject({
      kind: "wrong-off",
      id: load[0]!.id,
      to: "tray",
    });

    // تطبيق التلميحات واحداً تلو الآخر يصل دائماً إلى خطة مقبولة
    let board = empty.slice();
    const off = new Set<string>();
    for (let step = 0; step < 30; step++) {
      const h = u.hint(pieces, board, [...off]);
      if (!h) break;
      board = board.map((id) => (id === h.id ? null : id));
      off.delete(h.id);
      if (h.to === "off") off.add(h.id);
      else if (typeof h.to === "number") board[h.to] = h.id;
    }
    expect(u.check(pieces, board, [...off]).ok).toBe(true);
  });

  it("explains an adjacent clash", () => {
    const pieces: Piece[] = [
      { id: "A", imp: "AVI", div: "", kind: "avi", sp: "cat", cao: false },
      { id: "B", imp: "ICE", div: "9", kind: "dg", cao: false },
    ];
    const h = u.hint(pieces, ["A", "B", null, null, null, null, null, null, null], []);
    expect(h).toMatchObject({ kind: "clash", id: "B", other: "A", why: "ice", to: "tray" });
  });

  it("is open now that its rules match Table 9.3.A of DGR 67", () => {
    expect(u.locked).toBe(false);
  });
});

describe("ULD puzzle ending (player keeps the plan in view)", () => {
  const game = readFileSync("public/game/game.js", "utf8");
  const css = readFileSync("public/game/ui.css", "utf8");
  const html = readFileSync("public/game.html", "utf8");

  it("never stamps a label on top of the plan", () => {
    expect(css).not.toMatch(/\.uld-grid\.(ok|solved|failed)::after/);
    expect(game).not.toContain("uldEl.grid.dataset.stamp");
  });

  it("shows the result beside the plan, not over it", () => {
    expect(html).toMatch(/<div class="uld-actions">[\s\S]*?<\/div><div id="uld-result"/);
    expect(css).toContain(".uld.ended .uld-actions{display:none}");
  });

  it("stays open until the player presses Continue (no auto-close)", () => {
    expect(game).not.toMatch(/setTimeout\(uldHide/);
    expect(game).toContain("if(uldEl.cont) uldEl.cont.addEventListener('click', uldContinue);");
    // Enter يكمل بعد النهاية، و✕ بعد النهاية متابعة بلا غرامة
    expect(game).toContain("if(uldP.closing) uldContinue(); else uldSubmit();");
    expect(game).toContain("if(uldP.active && uldP.closing){ uldContinue(); return; }");
  });

  it("shows a correct plan when time runs out", () => {
    const fail = game.slice(
      game.indexOf("function uldFail(){"),
      game.indexOf("function uldClose(){"),
    );
    expect(fail).toContain("U.solve(uldP.pieces)");
    expect(fail).toContain("uldEnd('failed'");
  });
});
