import { readFileSync } from "node:fs";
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
