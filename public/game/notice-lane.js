/* ===== مسار الإشعارات (Notice lane) =====
   المشكلة الجذرية: كل إشعار في منتصف أعلى الشاشة كان يحدد موضعه بقيمة ثابتة خاصة به
   (شارة المفتش، شريط الحريق، شريط الازدحام، شارة أحداث الوردية مثل VIP، فقاعة الشرح، الرسالة
   المؤقتة، لافتة الباليه)، ولا يعرف أي منها مكان الآخر ولا الارتفاع الحقيقي لشريط HUD. فحين ينزل
   شريط FOD إلى سطر ثانٍ على الشاشات الضيقة، أو يظهر إشعاران معاً، يتراكبان.

   الحل: مسار واحد. نقيس حواف عناصر HUD الثابتة الفعلية، ثم نرصّ الإشعارات الظاهرة بالترتيب أدناه،
   كلٌّ تحت ما يعلوه مما يشاركه العرض الأفقي. كل إشعار يحتفظ بموضعه الافتراضي وحركته في CSS:
       top: max(<الموضع الافتراضي>, var(--lane-min, 0px))
   فالمسار لا يحرّك إشعاراً إلا إلى الأسفل، وفقط حين يوجد ما يغطيه.

   لإضافة إشعار جديد: أضفه إلى LANE بالترتيب، واجعل top في CSS بالصيغة أعلاه
   (ومع center: true إن كان متمركزاً بـ translate(-50%,-50%)). كل إشعارات المسار تستخدم left:50%. */
(function () {
  "use strict";

  // الترتيب من الأعلى إلى الأسفل حسب الأهمية
  const LANE = [
    { sel: "#inspector-badge" },
    { sel: "#fire-banner" },
    { sel: "#jam-banner" },
    { sel: "#shift-chip" },
    { sel: "#hazard-chip" },
    { sel: "#smallfire-chip" },
    // بطاقات رسائل الحريق الصغير: مثبّتة إلى اليمين لا إلى الوسط (تُقاس بلا تمركز)
    { sel: "#sf-msg" },
    { sel: "#intro" },
    { sel: "#toast" },
    // تكبر حتى 1.15 أثناء حركة الظهور (balletPop): نحجز مساحتها المكبّرة
    { sel: "#ballet-banner", center: true, grow: 1.15 },
  ];
  // عناصر HUD الثابتة التي لا يجوز أن يغطيها إشعار (تُقاس كما هي معروضة فعلاً)
  const FIXED = "#hud .hud-start, #hud .hud-end, #fod-col, #stg, .top-btns, #drv";
  const GAP = 8;
  // نصف ارتفاع تقريبي لنص طائر (float-tag) المتمركز على نقطته
  const FX_HALF = 18;

  const shown = (el, cs) =>
    cs.display !== "none" && cs.visibility !== "hidden" && +cs.opacity > 0.02 && el.offsetWidth > 0;
  // للإشعارات: «ظاهر» منذ لحظة طلب الظهور، لا حين تصل شفافيته المتدرجة إلى قيمة مرئية —
  // وإلا يُرسم أول إطار فوق غيره. والمختفي تدريجياً يبقى محجوزاً حتى يختفي فعلاً.
  const wanted = (el, cs) =>
    cs.display !== "none" &&
    el.offsetWidth > 0 &&
    (el.classList.contains("on") || el.classList.contains("show") || el.style.opacity === "1" ||
      (cs.visibility !== "hidden" && +cs.opacity > 0.02));
  const overlapsX = (a, l, r) => a.right > l + 2 && a.left < r - 2;

  let observer = null;
  const watched = new Set();

  function layout() {
    const vh = innerHeight;
    const blocks = [];
    document.querySelectorAll(FIXED).forEach((e) => {
      const cs = getComputedStyle(e);
      if (!shown(e, cs)) return;
      const r = e.getBoundingClientRect();
      if (r.height && r.bottom < vh * 0.5) blocks.push({ left: r.left, right: r.right, bottom: r.bottom });
    });

    let laneBottom = 0;
    for (const n of LANE) {
      const el = document.querySelector(n.sel);
      if (!el) continue;
      watch(el);
      const cs = getComputedStyle(el);
      // المخفي يحتفظ بآخر قيمة حتى لا يقفز أثناء اختفائه التدريجي
      if (!wanted(el, cs)) continue;
      const par = el.offsetParent;
      if (!par) continue;
      const pr = par.getBoundingClientRect();
      const g = n.grow || 1;
      const w = el.offsetWidth * g,
        h = el.offsetHeight * g;
      // إشعارات الوسط تُحدَّد بـ left:50% مع translateX(-50%)، وإشعارات اليمين بـ left:auto:
      // هذه تُقاس من موضعها كما هو بلا تمركز، وإلا حُسب عرضها في المكان الخطأ فتراكبت.
      const centered = cs.left !== "auto";
      const left = pr.left + el.offsetLeft - (centered ? w / 2 : 0),
        right = left + w;
      let y = 0;
      for (const b of blocks) if (overlapsX(b, left, right)) y = Math.max(y, b.bottom + GAP);
      const want = Math.round(y - pr.top + (n.center ? h / 2 : 0)) + "px";
      if (el.style.getPropertyValue("--lane-min") !== want) el.style.setProperty("--lane-min", want);
      // الموضع النهائي بعد max() في CSS: هو ما يحجز المكان لمن تحته
      const top = pr.top + el.offsetTop - (n.center ? h / 2 : 0);
      blocks.push({ left, right, bottom: top + h });
      laneBottom = Math.max(laneBottom, top + h);
    }

    // النصوص الطائرة (+نقاط) تبدأ عند 44% من الشاشة: لا تبدأ فوق إشعار ظاهر
    const fx = document.getElementById("floating-fx");
    if (fx) {
      const fr = fx.getBoundingClientRect();
      const v = laneBottom ? Math.round(laneBottom - fr.top + GAP + FX_HALF) + "px" : "0px";
      if (fx.style.getPropertyValue("--fx-min") !== v) fx.style.setProperty("--fx-min", v);
    }
    // تغييراتنا نحن على style ليست حدثاً جديداً
    if (observer) observer.takeRecords();
  }

  let queued = 0;
  function schedule() {
    if (queued) return;
    queued = requestAnimationFrame(() => {
      queued = 0;
      layout();
    });
  }

  function watch(el) {
    if (!observer || watched.has(el)) return;
    watched.add(el);
    // class: ظهور/اختفاء بالإضافة والإزالة · style: الرسالة المؤقتة تظهر بتغيير opacity · المحتوى: يغيّر العرض
    observer.observe(el, { attributes: true, attributeFilter: ["class", "style"], childList: true, characterData: true, subtree: true });
  }

  function start() {
    if (window.MutationObserver) {
      observer = new MutationObserver(schedule);
      // شارة الأحداث (#shift-chip) تُنشأ لاحقاً داخل #hud
      const hud = document.getElementById("hud");
      if (hud) observer.observe(hud, { childList: true });
    }
    if (window.ResizeObserver) {
      const ro = new ResizeObserver(schedule);
      document.querySelectorAll(FIXED).forEach((e) => ro.observe(e));
    }
    addEventListener("resize", schedule);
    addEventListener("orientationchange", schedule);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(schedule);
    // شبكة أمان: تغيّرات لا تُلتقط بالمراقبة (حركة FOD بين السطرين، انتقالات CSS)
    setInterval(layout, 250);
    layout();
  }

  window.NoticeLane = { layout, LANE, FIXED };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
