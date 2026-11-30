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

describe("protected admin data", () => {
  it("lets only the Firebase admin read the login log and scores; players stay public for the leaderboard", () => {
    expect(rules).toMatch(/match \/logins\/\{doc\} \{\s*allow read: if isAdmin\(\);/);
    expect(rules).toMatch(/match \/scores\/\{doc\} \{\s*allow read: if isAdmin\(\);/);
    expect(rules).toMatch(/match \/players\/\{id\} \{\s*allow read: if true;/);
  });

  it("sends the admin token with queries and keeps the session across reloads", () => {
    expect(online).toContain("if(tok) headers.Authorization = 'Bearer ' + tok;");
    expect(online).toContain("async adminRestore()");
    expect(admin).toContain("try { await Online.adminLogin(code); }");
    // لا بصمة للرمز داخل الصفحة: التحقق عند Firebase فقط
    expect(admin).not.toMatch(/const HASH = '[0-9a-f]{64}'/);
    expect(admin).toContain("await Online.adminRestore();");
  });
  it("sends every other copy of the admin page to the Firebase one", () => {
    const head = admin.slice(0, admin.indexOf('<meta name="viewport"'));
    expect(head).toContain("location.replace('https://'+H+'/admin.html'");
    expect(head).toContain("var H='transom-cargo-game.web.app'");
    expect(head).toMatch(/github\\\.io/);
  });
  it("lets the admin reveal the typed password and hides it again on submit", () => {
    expect(admin).toContain("document.querySelectorAll('input[type=password]').forEach(inp =>");
    expect(admin).toContain("inp.type = on ? 'text' : 'password'");
    expect(admin).toContain("pwShow($('code'), false);");
    expect(admin).toContain("showPw:'إظهار كلمة المرور'");
  });
  it("keeps phone keyboards from changing the password", () => {
    expect(admin).toContain('id="code" type="password" autocapitalize="off" autocorrect="off"');
    expect(admin).toContain("try { await Online.adminLogin(t); }");
  });
});
