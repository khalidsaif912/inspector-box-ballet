import { existsSync, readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

/* الرسائل المؤقتة وفقاعات الشرح غير الموقِفة تظهر في شريط جانبي يسار الشاشة بدل الوسط،
   والنوافذ التي توقف اللعب وتنتظر نقرة تبقى في الوسط. */
const feed = readFileSync("public/game/message-feed.js", "utf8");
const game = readFileSync("public/game/game.js", "utf8");
const html = readFileSync("public/game.html", "utf8");
const sw = readFileSync("public/sw.js", "utf8");
const prep = readFileSync("scripts/prepare-site.sh", "utf8");
const css = readFileSync("public/game/ui.css", "utf8");
const report = readFileSync("public/game/shift-report.js", "utf8");

describe("side message feed", () => {
  it("routes toast() and non-blocking showIntro() to the feed", () => {
    expect(game).toMatch(
      /function toast\(t, col, ms\)\{\n[^\n]*\nif\(window\.MsgFeed\)\{ MsgFeed\.push\(/,
    );
    expect(game).toContain(
      "if(!hold && window.MsgFeed){ MsgFeed.push(html, null, ms, { rich: true }); return; }",
    );
  });

  it("keeps at most three cards, never blocks taps and sits on the left", () => {
    expect(feed).toContain("const MAX = 3;");
    expect(css).toMatch(/#msg-feed\{position:absolute;[^}]*left:max\(10px[^}]*pointer-events:none/);
  });

  it("is loaded, cached offline and versioned on publish", () => {
    expect(html).toContain('<script src="game/message-feed.js"></script>');
    expect(sw).toContain('"./game/message-feed.js"');
    expect(prep).toContain("game/message-feed.js?v=$V");
  });
});

describe("shift report mistake zoom", () => {
  it("makes each mistake row a button that opens an enlarged card", () => {
    expect(report).toContain('data-rv="');
    expect(report).toContain('role="button" tabindex="0"');
    expect(report).toContain("el.id = 'rv-zoom'");
    expect(css).toContain("#rv-zoom.on{display:flex");
  });
});

describe("certificate question pictures", () => {
  type Q = { id: string };
  const ctx: {
    window: {
      InspectorQuiz?: { topicImages(q: Q): { before: string; after: string }; defaults(): Q[] };
    };
  } = { window: {} };
  runInNewContext(readFileSync("public/game/quiz-rules.js", "utf8"), ctx);
  const IQ = ctx.window.InspectorQuiz!;
  const byId = (id: string) => IQ.defaults().find((q) => q.id === id)!;

  it("shows the certificate logo with its question, never a picture that spells the answer", () => {
    expect(IQ.topicImages(byId("d17"))).toEqual({
      before: "game/images/quiz/logo-ceiv-fresh.png",
      after: "game/images/quiz/ceiv-fresh.svg",
    });
    expect(IQ.topicImages(byId("d13")).before).toBe("game/images/quiz/logo-ceiv-pharma.png");
    expect(IQ.topicImages(byId("d23")).before).toBe("game/images/quiz/logo-iso-9001.png");
    expect(IQ.topicImages(byId("d20")).before).toBe("game/images/quiz/logo-haccp.png");
    // «ماذا يعني HACCP/GDP/RA3؟»: الشعار مكتوب حوله المعنى، فتظهر اللوحة المحايدة بدلاً منه
    for (const id of ["d19", "d21", "d26"])
      expect(IQ.topicImages(byId(id)).before, id).toMatch(/cert-.*\.svg$/);
    // PCR هو الجواب نفسه: لا صورة قبل الإجابة
    expect(IQ.topicImages(byId("d18"))).toEqual({ before: "", after: "game/images/quiz/pcr.svg" });
  });

  it("has a picture file for every certificate question", () => {
    for (const id of ["d13", "d17", "d19", "d20", "d21", "d22", "d23", "d24", "d25", "d26"]) {
      const t = IQ.topicImages(byId(id));
      expect(existsSync("public/" + t.before), id).toBe(true);
      expect(existsSync("public/" + t.after), id).toBe(true);
    }
  });
});
