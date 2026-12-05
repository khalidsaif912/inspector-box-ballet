#!/usr/bin/env node
/* حارس شارة رقم النسخة في الغلاف.
 *
 * الصفحات (`index.html` و`game/game.js`) تقرأ رقم النسخة من `VERSION` في `sw.js` بتعبير نمطي.
 * و`prepare-site.sh` يضيف لاحقة البناء إلى تلك القيمة ("v242" ← "v242-<sha8>") كي يتغيّر اسم
 * الكاش مع كل نشر. إن كان تعبير الصفحة أضيق من القيمة المنشورة لم يُطابق، فتُخفى الشارة في
 * الغلاف وتُفرَّغ خانة «الإصدار» في بطاقة اللعبة — وهذا ما حدث فعلاً في v242.
 *
 * هذا الحارس يستخرج كل تعبير نمطي يذكر VERSION من ملفات `_site` ويجرّبه على `_site/sw.js`
 * المبنيّ فعلاً، فيفشل النشر إن عاد أيٌّ منها بلا مطابقة.
 *
 * الاستخدام: node scripts/check-version-badge.mjs [مجلد الموقع]   (الافتراضي: _site)
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

const site = process.argv[2] || "_site";
const PAGES = ["index.html", "game/game.js"];

const sw = readFileSync(join(site, "sw.js"), "utf8");
const published = /const VERSION = "([^"]*)"/.exec(sw);
if (!published) {
  console.error(`check-version-badge: no \`const VERSION = "…"\` in ${site}/sw.js`);
  process.exit(1);
}

let failed = 0;
for (const page of PAGES) {
  const src = readFileSync(join(site, page), "utf8");
  // كل تعبير نمطي حرفي في سطر واحد يذكر VERSION، مثل /VERSION\s*=\s*"(v[^"]+)"/
  const literals =
    src.match(/\/[^/\n\\]*(?:\\.[^/\n\\]*)*VERSION[^/\n\\]*(?:\\.[^/\n\\]*)*\/[gimsuy]*/g) || [];
  if (!literals.length) {
    console.error(
      `check-version-badge: ${page} reads no VERSION pattern — did the version badge get removed?`,
    );
    failed++;
    continue;
  }
  for (const literal of literals) {
    const cut = literal.lastIndexOf("/");
    let re;
    try {
      re = new RegExp(literal.slice(1, cut), literal.slice(cut + 1));
    } catch {
      continue; // ليس تعبيراً صالحاً (قسمة في الكود مثلاً) — تجاهله
    }
    const hit = re.exec(sw);
    if (!hit) {
      console.error(
        `check-version-badge: ${page} pattern ${literal} does not match the built version "${published[1]}" — ` +
          `the badge would render empty. Widen the pattern (the build appends "-<sha8>").`,
      );
      failed++;
    } else {
      console.log(`check-version-badge: ${page} ${literal} → ${hit[1] ?? hit[0]}`);
    }
  }
}

process.exit(failed ? 1 : 0);
