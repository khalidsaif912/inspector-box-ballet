/* ===== فئة الجهاز وجودة الرسم =====
   يُحمَّل قبل game.js ويقرّر قبل إنشاء WebGLRenderer (antialias لا يتغيّر بعد إنشاء السياق):
     high: كمبيوتر وهواتف رائدة — كل شيء كما هو.
     mid : هواتف متوسطة — كثافة بكسل 1.5، ظل 1024 بلا تنعيم ويُحدَّث كل إطارين، بلا أضواء المناطق الزخرفية.
     low : هواتف ضعيفة — كثافة 1، بلا تنعيم حواف، بلا ظلال، أضواء أقل، ومعاينة الغلاف أبطأ.
   المدخلات: اسم معالج الرسوميات (WEBGL_debug_renderer_info) + الذاكرة + الأنوية + نوع المؤشر.
   الاختيار اليدوي من «الإعدادات» (acg_q) يغلب الكشف، و?q=low|mid|high يغلب الاثنين (للاختبار).
   أثناء اللعب: إن بقي الجهاز بطيئاً بعد أدنى دقة تنزل الفئة درجة (لا تصعد أثناء الجلسة) وتُحفظ
   (acg_q_auto) لثلاثة أيام فتبدأ الجلسة القادمة منها مباشرة. */
(function (root) {
  const ORDER = ["low", "mid", "high"];
  const KEY_USER = "acg_q";
  const KEY_AUTO = "acg_q_auto";
  const AUTO_TTL = 3 * 24 * 3600 * 1000;

  const SETTINGS = {
    high: {
      dprCap: 2,
      antialias: true,
      shadows: true,
      shadowRes: 2048,
      softShadows: true,
      shadowEvery: 1,
      zoneLights: 2,
      anisotropy: 16,
      frameMinMs: 0,
      coverMinMs: 0,
      previewMs: 33,
      previewDpr: 1.5,
      minScale: 0.5,
    },
    mid: {
      dprCap: 1.5,
      antialias: true,
      shadows: true,
      shadowRes: 1024,
      softShadows: false,
      shadowEvery: 2,
      zoneLights: 1,
      anisotropy: 4,
      frameMinMs: 10,
      coverMinMs: 30,
      previewMs: 66,
      previewDpr: 1,
      minScale: 0.5,
    },
    low: {
      dprCap: 1,
      antialias: false,
      shadows: false,
      shadowRes: 512,
      softShadows: false,
      shadowEvery: 0,
      zoneLights: 0,
      anisotropy: 2,
      frameMinMs: 10,
      coverMinMs: 40,
      previewMs: 120,
      previewDpr: 1,
      minScale: 0.6,
    },
  };

  const valid = (t) => ORDER.indexOf(t) >= 0;

  /* تصنيف معالج الرسوميات من اسمه. null = لا نعرفه فنعتمد على بقية المؤشرات. */
  function gpuClass(name) {
    const g = String(name || "").toLowerCase();
    if (!g) return null;
    if (/swiftshader|llvmpipe|software|basic render|softpipe/.test(g)) return "low";
    if (/powervr|sgx|videocore|vivante|mali-[34]\d\d|mali-t\d/.test(g)) return "low";
    let m = /mali-g(\d+)/.exec(g);
    if (m) {
      const n = +m[1];
      // G31/G51/G52/G71/G72: هواتف اقتصادية · G57/G68/G76/G77/G610/G615: متوسطة · G78 وما فوق: رائدة
      if (n === 31 || n === 51 || n === 52 || n === 71 || n === 72) return "low";
      if (n === 78 || n >= 710) return "high";
      return "mid";
    }
    if (/immortalis/.test(g)) return "high";
    m = /adreno[^\d]*(\d{3})/.exec(g);
    if (m) {
      const n = +m[1];
      if (n < 600 || (n >= 600 && n <= 612)) return "low"; // 5xx وما قبل، و605–612 (Snapdragon 4xx/6xx القديمة)
      if (n < 640) return "mid"; // 616–630
      return "high"; // 640+ و7xx
    }
    if (/xclipse/.test(g)) return "high";
    if (/apple/.test(g)) return null; // Safari يُخفي الطراز: نقرّر من باقي المؤشرات
    return null;
  }

  /* القرار الخالص (بلا DOM) — مغطّى باختبارات Vitest.
     info: { gpu, mem, cores, mobile, screenPx, saveData, forced, user, auto } */
  function pick(info) {
    const i = info || {};
    if (valid(i.forced)) return i.forced;
    if (valid(i.user)) return i.user;
    let tier;
    if (!i.mobile) {
      // الكمبيوتر يبقى «عالية» (حتى Intel HD المدمج): النزول التلقائي أثناء اللعب يحمي البطيء فعلاً.
      // الاستثناء الوحيد: عرض برمجي بلا معالج رسوميات.
      tier = gpuClass(i.gpu) === "low" ? "low" : "high";
    } else {
      const g = gpuClass(i.gpu);
      tier = g || "mid";
      const mem = +i.mem || 0,
        cores = +i.cores || 0;
      if ((mem && mem <= 2) || (cores && cores <= 4)) tier = "low";
      else if (mem && mem <= 4 && tier === "high") tier = "mid";
      // هاتف بلا اسم معالج معروف وذاكرة كبيرة: متوسط احتياطاً (الصعود ليس آمناً، النزول تلقائي)
      if (i.saveData && tier === "high") tier = "mid";
    }
    // نزول سابق مسجّل أثناء اللعب: لا نبدأ أعلى منه
    if (valid(i.auto) && ORDER.indexOf(i.auto) < ORDER.indexOf(tier)) tier = i.auto;
    return tier;
  }

  function lower(t) {
    const k = ORDER.indexOf(t);
    return k > 0 ? ORDER[k - 1] : null;
  }

  /* نافذة قياس الإطارات: هل الجهاز مُثقل فعلاً؟
     جهاز مقفول على 30 إطاراً (وضع توفير الطاقة في iOS مثلاً) يعطي إطارات ثابتة قرب 33ms:
     هذا سقف من النظام لا إرهاق، فلا نخفض الجودة بسببه. */
  function verdict(avg, jitter) {
    if (!(avg > 0)) return "ok";
    const capped30 = avg > 1 / 35 && avg < 1 / 28 && jitter < 0.004;
    if (avg > 1 / 35 && !capped30) return "slow";
    if (avg < 1 / 52) return "fast";
    return "ok";
  }

  function readStore(k) {
    try {
      return root.localStorage ? root.localStorage.getItem(k) : null;
    } catch (e) {
      return null;
    }
  }
  function writeStore(k, v) {
    try {
      if (!root.localStorage) return;
      if (v == null) root.localStorage.removeItem(k);
      else root.localStorage.setItem(k, v);
    } catch (e) {
      /* وضع التصفح الخاص: نكمل بلا حفظ */
    }
  }

  function probeGpu() {
    try {
      const cv = root.document.createElement("canvas");
      const gl = cv.getContext("webgl") || cv.getContext("experimental-webgl");
      if (!gl) return "";
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      const name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      const lose = gl.getExtension("WEBGL_lose_context");
      if (lose) lose.loseContext(); // لا نترك سياقاً ثانياً حيّاً على هاتف ضعيف
      return String(name || "");
    } catch (e) {
      return "";
    }
  }

  function storedAuto() {
    const raw = readStore(KEY_AUTO);
    if (!raw) return null;
    const p = raw.split("@");
    if (!valid(p[0]) || !(Date.now() - +p[1] < AUTO_TTL)) {
      writeStore(KEY_AUTO, null);
      return null;
    }
    return p[0];
  }

  function detect() {
    const nav = root.navigator || {};
    let forced = null;
    try {
      forced = new URLSearchParams(root.location.search).get("q");
    } catch (e) {
      /* بلا location في الاختبار */
    }
    const mm = (q) => !!(root.matchMedia && root.matchMedia(q).matches);
    const dpr = root.devicePixelRatio || 1;
    const scr = root.screen || {};
    const info = {
      gpu: probeGpu(),
      mem: nav.deviceMemory || 0,
      cores: nav.hardwareConcurrency || 0,
      mobile: mm("(pointer: coarse)") || /Android|iPhone|iPad|Mobile/i.test(nav.userAgent || ""),
      screenPx: (scr.width || 0) * (scr.height || 0) * dpr * dpr,
      saveData: !!(nav.connection && nav.connection.saveData),
      forced: forced,
      user: readStore(KEY_USER),
      auto: storedAuto(),
    };
    const tier = pick(info);
    return { tier: tier, info: info, choice: valid(info.forced) ? info.forced : valid(info.user) ? info.user : "auto" };
  }

  const api = {
    ORDER: ORDER,
    SETTINGS: SETTINGS,
    gpuClass: gpuClass,
    pick: pick,
    lower: lower,
    verdict: verdict,
    settings: (t) => SETTINGS[valid(t) ? t : "high"],
    /* يُسجَّل النزول أثناء اللعب فقط في الوضع التلقائي */
    rememberAuto: (t) => writeStore(KEY_AUTO, valid(t) ? t + "@" + Date.now() : null),
    /* اختيار اللاعب: auto | low | mid | high */
    setChoice: (c) => {
      writeStore(KEY_USER, valid(c) ? c : null);
      writeStore(KEY_AUTO, null);
    },
    detect: detect,
  };

  if (root.document) {
    const d = detect();
    api.tier = d.tier;
    api.choice = d.choice;
    api.info = d.info;
  }
  root.DeviceTier = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
