#!/usr/bin/env bash
# يجهّز مجلد _site للنشر من public/: نفس الملفات تماماً لـ GitHub Pages و Firebase Hosting.
# الاستخدام: bash scripts/prepare-site.sh [رقم النسخة]  (الافتراضي: أول 8 أحرف من GITHUB_SHA)
set -euo pipefail
rm -rf _site
mkdir _site
cp -R public/. _site/
touch _site/.nojekyll
# كل ملف JS/CSS محلي يجب أن يحمل نسخة، وإلا خدمه الـ service worker من الكاش
# القديم بجانب bundles جديدة (game.js جديد مع game-rules.js قديم).
V="${1:-${GITHUB_SHA:-local0000}}"; V="${V::8}"
for f in _site/game.html _site/index.html _site/m1/pairs.html; do
  sed -i "s|game/game.css|game/game.css?v=$V|g; s|game/touch-ui.js|game/touch-ui.js?v=$V|g; s|game/game.js|game/game.js?v=$V|g; s|game/device-tier.js|game/device-tier.js?v=$V|g; s|game/crew-rig.js|game/crew-rig.js?v=$V|g; s|game/character-rig.js|game/character-rig.js?v=$V|g; s|game/mixamo-rig.js|game/mixamo-rig.js?v=$V|g; s|game/inspector-rig.js|game/inspector-rig.js?v=$V|g; s|game/game-rules.js|game/game-rules.js?v=$V|g; s|game/progress-rules.js|game/progress-rules.js?v=$V|g; s|game/quiz-rules.js|game/quiz-rules.js?v=$V|g; s|game/progress-game.js|game/progress-game.js?v=$V|g; s|game/notice-lane.js|game/notice-lane.js?v=$V|g; s|game/message-feed.js|game/message-feed.js?v=$V|g; s|game/ambient-staff.js|game/ambient-staff.js?v=$V|g; s|game/reporter.js|game/reporter.js?v=$V|g; s|game/janitor.js|game/janitor.js?v=$V|g; s|game/dock-doors.js|game/dock-doors.js?v=$V|g; s|game/belt-tunnels.js|game/belt-tunnels.js?v=$V|g; s|game/hazards.js|game/hazards.js?v=$V|g; s|game/ped-quiz.js|game/ped-quiz.js?v=$V|g; s|game/ext-clear.js|game/ext-clear.js?v=$V|g; s|game/ambience.js|game/ambience.js?v=$V|g; s|game/shift-report.js|game/shift-report.js?v=$V|g; s|game/music.js|game/music.js?v=$V|g; s|game/game-hub.js|game/game-hub.js?v=$V|g; s|game/online.js|game/online.js?v=$V|g; s|game/i18n.js|game/i18n.js?v=$V|g; s|vendor/three.min.js|vendor/three.min.js?v=$V|g; s|vendor/GLTFLoader.js|vendor/GLTFLoader.js?v=$V|g; s|vendor/DRACOLoader.js|vendor/DRACOLoader.js?v=$V|g; s|vendor/gltf-draco.js|vendor/gltf-draco.js?v=$V|g; s|game/ui.css|game/ui.css?v=$V|g; s|game/hud-dock.css|game/hud-dock.css?v=$V|g; s|game/fire-alert.css|game/fire-alert.css?v=$V|g; s|game/hud-dock.js|game/hud-dock.js?v=$V|g; s|game/code-pad.js|game/code-pad.js?v=$V|g; s|game/small-fire.js|game/small-fire.js?v=$V|g; s|theme.js|theme.js?v=$V|g; s|sw.js|sw.js?v=$V|g" "$f"
done
# صفحة الإدارة تستخدم ملفات اللعبة نفسها (online.js...): نسخة لكل منها، وإلا بقي online.js القديم من الكاش
sed -i -E "s#(src|href)=\"(game/[A-Za-z0-9._-]+\.(js|css))\"#\1=\"\2?v=$V\"#g" _site/admin.html
# غيّر اسم الكاش كي يمسح activate الكاش القديم بدل أن يتراكم بلا حد.
sed -i -E "s|const VERSION = \"([^\"]+)\"|const VERSION = \"\1-$V\"|" _site/sw.js
# حارس: أي مرجع محلي بلا ?v= يعني نشراً غير آمن.
for f in _site/game.html _site/index.html _site/m1/pairs.html _site/admin.html; do
  left=$(grep -Eo '(src|href)="[^":]*\.(js|css)"' "$f" || true)
  if [ -n "$left" ]; then
    echo "unversioned asset reference in $f:" >&2
    echo "$left" >&2
    exit 1
  fi
done
# حارس: تعبير شارة رقم النسخة في الصفحات يجب أن يطابق VERSION بعد إضافة لاحقة البناء أعلاه،
# وإلا ظهرت خانة «الإصدار» فارغة في بطاقة اللعبة واختفت الشارة من الغلاف (حدث في v242).
node scripts/check-version-badge.mjs _site

test -f _site/index.html
test -f _site/m1/pairs.html
grep -o 'game/game\.\(css\|js\)?v=[a-f0-9]*' _site/game.html
grep -o 'game/game-rules\.js?v=[a-f0-9]*' _site/game.html
grep -o 'const VERSION = "[^"]*"' _site/sw.js
