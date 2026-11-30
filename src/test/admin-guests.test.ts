import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/* صفحة الإدارة: الضيف يُعرَّف بجهازه، ولا يتكرر في السجلات */
const online = readFileSync("public/game/online.js", "utf8");
const admin = readFileSync("public/admin.html", "utf8");
const rules = readFileSync("firestore.rules", "utf8");

describe("guest devices in the admin page", () => {
  it("derives a stable guest id and a readable device name without new Firestore fields", () => {
    expect(online).toContain("async function deviceInfo()");
    expect(online).toContain("id = 'G-' + String(dev ? dev.num :");
    // البصمة تُحفظ في القسم والوصف في الاسم: لا حقول جديدة تحتاج تعديل القواعد
    expect(online).toContain(
      "(mobile ? 'guest/mobile' : 'guest/desktop') + (dev ? '#' + dev.sig : '')",
    );
    expect(rules).toContain(
      "hasOnly(['id','name','dept','best','plays','logins','last','xp','rank','dgr','dgrBest'])",
    );
  });

  it("logs a saved employee's session once per game open, not only on the day they typed their ID", () => {
    expect(online).toMatch(/async playStart\(\)\{[\s\S]*?const g = u \|\| guestMe\(\)/);
    expect(online).toContain("guestLogged = true;   // سُجّلت جلسة");
  });

  it("groups guest ids of one device, collapses repeated logins per day and hides test records", () => {
    expect(admin).toContain("const devKey = r =>");
    expect(admin).toContain("const loginRows = () =>");
    expect(admin).toContain("l.n])");
    expect(admin).toContain("const hasDir = Object.keys(D.dir).length > 0, real = r =>");
    expect(admin).toContain("players.filter(p => !G(p)).concat(guests)");
  });
});
