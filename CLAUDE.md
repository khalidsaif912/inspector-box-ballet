# ملاحظات المشروع للمساعد

اقرأ أيضاً `AGENTS.md` (قواعد الكود والاختبارات).

## تحويل الصور إلى نماذج ثلاثية الأبعاد (GLB) — Meshy

كلما طلب المستخدم تحويل صورة (شخص، جهاز، أداة، أي شيء) إلى نموذج ثلاثي الأبعاد أو GLB، استخدم موقع **Meshy**:

- الرابط: https://www.meshy.ai/workspace (قسم **Model** ← Image to 3D). حساب المستخدم مسجّل الدخول في المتصفح المدمج.
- الخطوات المعتادة:
  1. جهّز الصورة (قص، تكبير، خلفية بسيطة). لرفعها دون تدخل المستخدم: ضعها في المستودع العام تحت `docs/meshy-src/` وادفعها،
     ثم في صفحة Meshy (قسم Model) نفّذ JavaScript: `fetch('https://raw.githubusercontent.com/khalidsaif912/inspector-box-ballet/main/docs/meshy-src/<file>')`
     ← `File` ← `DataTransfer` ← ضعها في `input[type=file]` وأطلق حدث `change`. (لا ترفع صور الأشخاص إلى المستودع العام:
     صور الأشخاص تُحفظ في مجلد `GAME1` ويسحبها المستخدم بنفسه إلى مربع الرفع في قسم Model — لا قسم Image.)
  2. Generate ثم **Texture** (زر الملمس في شريط الأدوات، من الصورة نفسها) ثم **Remesh** (مجاني: ~30K مثلث للشخصيات، ~5–10K للأدوات الصغيرة).
  3. للشخصيات: Pose = A-Pose، ثم **Animate** ← Rig (Humanoid) ← أضف الحركات (مثلاً Walking · Idle 3 · Carry Heavy Object Walk · Male Bend Over Pick Up)، وفي التنزيل: glb · Mixamo · All Added · Single file.
  4. التنزيل من المتصفح المدمج لا يصل إلى جهاز المستخدم، وخادم ملفات Meshy محجوب عن بيئة العمل السحابية: خذ الرابط الموقّع من طلب `asset-url` في سجل الشبكة وأرسله للمستخدم ليفتحه في متصفحه العادي ثم ينقل الملف إلى `GAME1`.
  5. اضغط الملف للعبة: نسوج WebP (2048 للكمبيوتر، 1024 لنسخة `-mobile.glb`) ثم ضعه في `public/game/models/`.
- الأمثلة الحالية: reporter، janitor، clerk، inspector-omani، cargo-worker (عامل نقل البضائع)، وجهاز قياس الجرعة PED.
