import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

/* تنويع أسئلة المفتش: لا تكرار حتى تُستنفد الأسئلة، وصيغ متعددة لسؤال CAO، وأسئلة جديدة */
type Q = { id: string; q: string; qEn: string; a: string[]; aEn: string[]; on: boolean };
type Pair = [string, string];
type Variant = { q: Pair; accept: Pair; stow?: Pair; reject: Pair };
type Quiz = {
  defaults(): Q[];
  pick(list: Q[], recent?: string[], rng?: () => number): Q | null;
  remember(recent: string[], id: string, list: Q[]): string[];
  caoVariant(placard: boolean, n: number): Variant;
  CAO_ID: string;
  withCao(list: Q[]): Q[];
};
const ctx: Record<string, unknown> = {};
runInNewContext(readFileSync("public/game/quiz-rules.js", "utf8"), ctx);
const quiz = ctx["InspectorQuiz"] as Quiz;
const game = readFileSync("public/game/game.js", "utf8");

describe("inspector question variety", () => {
  it("has 38 bilingual default questions including fire, ULD and handling codes", () => {
    const list = quiz.defaults();
    expect(list.length).toBe(38);
    for (const q of list) {
      expect(q.qEn.length).toBeGreaterThan(5);
      expect(q.aEn.length).toBe(q.a.length);
    }
    const ids = list.map((q) => q.id);
    for (const id of ["d27", "d31", "d32", "d34", "d38"]) expect(ids).toContain(id);
  });

  it("never repeats a question until every question has been asked", () => {
    const list = quiz.defaults();
    let recent: string[] = [];
    const asked = new Set<string>();
    let r = 0.37;
    const rng = () => (r = (r * 9301 + 0.49297) % 1);
    for (let i = 0; i < list.length; i++) {
      const q = quiz.pick(list, recent, rng);
      expect(q).not.toBeNull();
      expect(asked.has(q!.id)).toBe(false);
      asked.add(q!.id);
      recent = quiz.remember(recent, q!.id, list);
    }
    expect(asked.size).toBe(list.length);
    // دورة جديدة: الذاكرة تبدأ بالسؤال الأخير فلا يعود مباشرة
    expect(recent.length).toBe(1);
    const next = quiz.pick(list, recent, rng);
    expect(next!.id).not.toBe(recent[0]);
  });

  it("rotates three phrasings of the CAO question without changing the right answer", () => {
    const seen = new Set<string>();
    for (let n = 0; n < 6; n++) {
      const v = quiz.caoVariant(false, n);
      seen.add(v.q[0]);
      expect(v.reject[0]).toMatch(/أرفض|شحن فقط/);
      expect(v.stow).toBeDefined();
    }
    expect(seen.size).toBe(3);
    const p = new Set([0, 1, 2].map((n) => quiz.caoVariant(true, n).q[0]));
    expect(p.size).toBe(3);
    expect(game).toContain("InspectorQuiz.caoVariant(placardQ, caoVarNext(placardQ))");
    expect(game).toContain("InspectorQuiz.remember(quizBank.recent, q.id, pool)");
  });

  it("treats the CAO question as one slot in the pool, with the same odds and no-repeat rule", () => {
    const list = quiz.defaults();
    const pool = quiz.withCao(list);
    expect(pool.length).toBe(list.length + 1);
    expect(pool.filter((q) => q.id === quiz.CAO_ID).length).toBe(1);
    expect(quiz.withCao(pool).length).toBe(pool.length); // لا يُضاف مرتين
    // يظهر مرة واحدة فقط في كل دورة كاملة مثل أي سؤال آخر
    let recent: string[] = [];
    let seen = 0;
    for (let i = 0; i < pool.length; i++) {
      const q = quiz.pick(pool, recent);
      if (q!.id === quiz.CAO_ID) seen++;
      recent = quiz.remember(recent, q!.id, pool);
    }
    expect(seen).toBe(1);
    expect(game).toContain("if(q.id === InspectorQuiz.CAO_ID){ evt.caoAt = [evt.t];");
    expect(game).toContain("evt.caoAt = [];");
  });
});
