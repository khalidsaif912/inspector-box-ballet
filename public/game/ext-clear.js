/* ===== عامل نقل البضائع (من صورة عامل حقيقي · Meshy) وعربة رفع المنصات اليدوية =====
   عامل واحد له ثلاثة أنواع من الأعمال، بالأولوية:

   ١) درس «ممر الطفاية المسدود»: مع بداية كل وردية توضع منصة صناديق على المنطقة المخططة
      «أبقِ خالياً» أمام طفاية الحريق (عمود x = -24). حين يندلع الحريق الصغير ويتجه الموظف إلى الطفاية
      تظهر بطاقة تنبيه كبيرة عن خطورة عرقلة الوصول إلى معدات الإطفاء، ثم يدخل العامل من الباب الأيسر
      دافعاً عربة رفع المنصات (Hand Pallet Truck)، يُدخل شوكتيها تحت المنصة ويرفعها، ويسحبها إلى
      «منطقة التخزين المؤقت» المعلّمة قرب الباب، ثم يغادر. تبقى المنطقة المخططة خالية.
   ٢) مساعد عند ازدحام الحزام: إن بقي على الحزام 7 طرود أو أكثر لثانيتين (ولا حريق)، يأتي من الباب الأيمن
      ويقف قرب نهاية الحزام، يلتقط بيديه حتى 3 طرود من آخر الحزام قبل أن تفوت، ويضعها على «منصة انتظار»
      أمام الحزام ليفرزها الموظف بنفسه. لا نقاط له؛ فقط ينقذ الطرود من الضياع. مرة كل 75 ثانية على الأكثر.
   ٣) أعمال عادية: كل 45–75 ثانية ينقل منصة بالعربة عبر المستودع: يُدخل منصة محمّلة من الباب الأيمن
      إلى منطقة التخزين المؤقت، أو يأخذ المنصة الموجودة هناك ويخرجها من الباب الأيمن.

   يفسح الطريق للاعب والرافعة والموظفين؛ وإن طال الانتظار أكثر من 3 ث يكمل طريقه (لا يتجمد).
   النموذج: game/models/cargo-worker(.glb|-mobile.glb) وإن لم يتوفر فـ mixamo-worker.glb.
   game.js يستدعي ExtClear.reset() مع كل وردية؛ الحركة بحلقة rAF خاصة تحترم «run». */
(function () {
  "use strict";
  /* ---------- عاملان بنفس الكود (طلب المستخدم 06/12) ----------
     makeWorker(cfg) يبني عاملاً كاملاً بكل منطقه (التفادي، حارس التعليق، العربة، IK الذراعين...).
     العامل الأول (ExtClear) يملك درس الطفاية والنشرة والبلاغ؛ الثاني (ExtClear2) «متين» وبشرته أفتح،
     ويتولى المهام فقط حين يكون الأول مشغولاً (أو لم يُحمَّل). ما يخص المستودع نفسه مشترك في SH:
     منصة الدرس، منطقة التخزين وحمولتها، منصة الانتظار، طابور المهام، مواعيد المهام، والنشرة. */
  const SH = {
    boxes: null,
    obs: null,
    pad: null,
    waitPad: null,
    padLoad: null,
    padRes: null, // من يتجه الآن إلى منطقة التخزين (لا يذهب اثنان إليها معاً)
    warned: false,
    reported: false,
    lessonDone: false,
    fireSeen: false,
    lastD: 99,
    queue: [],
    nextAmbient: 28,
    nextHelp: 0,
    waitSlots: 0,
    helpToast: false,
    W: null,
    workers: [],
  };
  const SHARED = ["boxes", "obs", "pad", "waitPad", "padLoad", "warned", "reported", "lessonDone", "fireSeen", "lastD", "queue", "nextAmbient", "nextHelp", "waitSlots", "helpToast"];

  function makeWorker(cfg) {
    const T = (a, e) => (window.I18N ? I18N.T(a, e) : a);
    const H = cfg.height || 3.5; // قامة عامل الشحن: بمقاس عامل المستودع (اللاعب 3.56)
    const WALK = 2.95 * (cfg.speed || 1); // سرعة المشي (أسرع: ينقل الطرود ولا يُبطئ العمل)
    const PUSH = 2.35 * (cfg.speed || 1); // مع العربة
    const DOOR_L = { x: -38.5, z: 6 }; // خارج باب الرصيف الأيسر (DOCK.z = 6)
    const DOOR_R = { x: 38.5, z: 6 };
    const PAD = { x: -29.2, z: 8.7 }; // منطقة التخزين المؤقت
    const WAIT = { x: 17.8, z: 7.9 }; // منصة انتظار الطرود أمام نهاية الحزام
    const BELT_STAND = { x: 19.8, z: 10.15 }; // موقف المساعد أمام الحزام
    const NEAR_WARN = 8.5;
    const JACK_OFF = 0.95; // العربة أمام العامل
    const FORK_C = 1.15; // مركز الشوكتين من أصل العربة

    const E = {
      boxes: null, // منصة الدرس (أمام الطفاية ثم في منطقة التخزين)
      obs: null,
      pad: null,
      waitPad: null,
      root: null,
      model: null,
      mixer: null,
      actions: {},
      cur: null,
      shown: false,
      x: DOOR_L.x,
      z: DOOR_L.z,
      yaw: 0,
      k: 1,
      jack: null,
      jackOn: false,
      padLoad: null, // المنصة الموجودة الآن في منطقة التخزين المؤقت
      job: null, // { kind, steps: [] }
      queue: [],
      warned: false,
      lessonDone: false,
      fireSeen: false,
      lastD: 99,
      clock: 0,
      nextAmbient: 28,
      nextHelp: 0,
      crowdT: 0,
      blockedT: 0,
      v: 0, // سرعته الحالية (تتسارع وتتباطأ تدريجياً)
      side: 0,
      head: null,
      handL: null,
      handR: null,
      rush: false, // درس الطفاية: يعمل بسرعة
      look: 0,
      carryItem: null,
      waitSlots: 0,
      helpToast: false,
      loading: false,
    };
    SHARED.forEach((key) => {
      delete E[key];
      Object.defineProperty(E, key, { get: () => SH[key], set: (v) => (SH[key] = v), enumerable: true });
    });
    E.id = cfg.name;
    SH.workers.push(E);
    // الزميل الآخر (للتفادي وتوزيع المهام)
    const mate = () => SH.workers.find((w) => w !== E) || null;
    // باب الدخول مزدحم بالزميل؟ لا يدخل اثنان من الممر نفسه معاً (الممر بلا عوائق ثابتة فلا يتفاديان فيه)
    const doorBusy = (door) => {
      const m = mate();
      return !!(m && m.shown && Math.hypot(m.x - door.x, m.z - door.z) < 7);
    };

    const spot = () => {
      const s = window.Hazards && Hazards.extSpot ? Hazards.extSpot() : { x: -24, z: -11.4 };
      return { x: s.x, z: s.z + 0.05 }; // وسط المنطقة المخططة «أبقِ خالياً» أمام العمود
    };

    /* ---------- مجسّمات: صناديق على منصة، عربة رفع، علامات أرضية ---------- */
    let boxTex = null;
    function boxMat() {
      if (!boxTex) {
        const c = document.createElement("canvas");
        c.width = c.height = 128;
        const g = c.getContext("2d");
        g.fillStyle = "#b8895a";
        g.fillRect(0, 0, 128, 128);
        g.fillStyle = "#d8b07c";
        g.fillRect(54, 0, 20, 128);
        g.strokeStyle = "rgba(70,40,15,.45)";
        g.lineWidth = 4;
        g.strokeRect(2, 2, 124, 124);
        g.fillStyle = "rgba(40,25,10,.55)";
        g.font = "900 22px sans-serif";
        g.fillText("↑↑", 14, 34);
        boxTex = new THREE.CanvasTexture(c);
        boxTex.encoding = THREE.sRGBEncoding;
      }
      return new THREE.MeshStandardMaterial({ map: boxTex, roughness: 0.85 });
    }
    function makeBoxes(n) {
      const g = new THREE.Group();
      g.name = "cargo-pallet";
      const wood = new THREE.MeshStandardMaterial({ color: 0x9c7446, roughness: 0.9 });
      // منصة خشبية: ثلاث عوارض سفلية (تمر الشوكتان بينها) وسطح علوي
      [-0.45, 0, 0.45].forEach((o) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 1.1), wood);
        m.position.set(o * 1.25, 0.055, 0);
        g.add(m);
      });
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.05, 1.1), wood);
      top.position.y = 0.135;
      g.add(top);
      const M = boxMat();
      const spots = [
        [-0.3, 0.42, 0, 0.6, 0.55, 0.6, 0.08],
        [0.32, 0.42, 0.05, 0.6, 0.55, 0.6, -0.1],
        [0.0, 0.94, 0.02, 0.62, 0.5, 0.55, 0.15],
        [0.02, 1.4, -0.02, 0.5, 0.42, 0.5, 0.3],
      ];
      spots.slice(0, n || 3).forEach(([x, y, z, w, h, d, ry]) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M);
        m.position.set(x, y, z);
        m.rotation.y = ry;
        g.add(m);
      });
      g.traverse((o) => {
        if (o.isMesh) o.castShadow = o.receiveShadow = true;
      });
      return g;
    }
    function makeJack() {
      // عربة رفع منصات يدوية: شوكتان طويلتان، جسم المضخة بعجلة، ومقبض مائل بعارضة أفقية
      const g = new THREE.Group();
      g.name = "pallet-jack";
      const orange = new THREE.MeshStandardMaterial({ color: 0xf08c1a, roughness: 0.45, metalness: 0.3 });
      const steel = new THREE.MeshStandardMaterial({ color: 0x2c3138, roughness: 0.4, metalness: 0.7 });
      const rubber = new THREE.MeshStandardMaterial({ color: 0x111316, roughness: 0.9 });
      const box = (w, h, d, m, x, y, z) => {
        const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
        o.position.set(x, y, z);
        o.castShadow = o.receiveShadow = true;
        g.add(o);
        return o;
      };
      [-0.29, 0.29].forEach((x) => {
        box(0.24, 0.09, 2.0, orange, x, 0.085, FORK_C);
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 10), rubber);
        w.rotation.z = Math.PI / 2;
        w.position.set(x, 0.05, FORK_C + 0.88);
        g.add(w);
      });
      box(0.86, 0.2, 0.28, orange, 0, 0.14, 0.08); // عارضة الربط
      box(0.32, 0.42, 0.3, orange, 0, 0.34, -0.02); // جسم المضخة
      box(0.2, 0.06, 0.2, steel, 0, 0.58, -0.02);
      const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.26, 14), rubber);
      wh.rotation.z = Math.PI / 2;
      wh.position.set(0, 0.11, -0.12);
      g.add(wh);
      // المقبض: من أعلى المضخة مائلاً نحو العامل حتى ارتفاع يديه
      const tiller = new THREE.Group();
      tiller.position.set(0, 0.6, -0.05);
      tiller.rotation.x = -0.42;
      g.add(tiller);
      // قضيب بطول 1 يُمدّ في كل إطار حتى تصل العارضة إلى يدي العامل تماماً (fitTiller)
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1, 0.07), steel);
      bar.scale.y = 1.35;
      bar.position.y = 0.67;
      bar.castShadow = true;
      tiller.add(bar);
      const grip = new THREE.Mesh(new THREE.BoxGeometry(1, 0.08, 0.08), rubber);
      grip.position.y = 1.35;
      tiller.add(grip);
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 6, 16, Math.PI), steel);
      loop.position.y = 1.33;
      tiller.add(loop);
      g.userData.tiller = { tiller, bar, grip, loop };
      return g;
    }
    function floorSign(w, h, title, sub, col, alpha) {
      const c = document.createElement("canvas");
      c.width = 512;
      c.height = Math.round((512 * h) / w);
      const g = c.getContext("2d");
      const W = c.width,
        Hh = c.height;
      g.fillStyle = alpha;
      g.fillRect(0, 0, W, Hh);
      g.save();
      g.beginPath();
      g.rect(0, 0, W, Hh);
      g.rect(24, 24, W - 48, Hh - 48);
      g.clip("evenodd");
      g.fillStyle = col;
      g.fillRect(0, 0, W, Hh);
      g.fillStyle = "#15181c";
      for (let k = -Hh; k < W + Hh; k += 40) {
        g.beginPath();
        g.moveTo(k, 0);
        g.lineTo(k + 20, 0);
        g.lineTo(k + 20 - Hh, Hh);
        g.lineTo(k - Hh, Hh);
        g.closePath();
        g.fill();
      }
      g.restore();
      g.fillStyle = "rgba(255,255,255,.88)";
      g.textAlign = "center";
      g.font = '900 60px "Cairo","Segoe UI",sans-serif';
      g.fillText(title, W / 2, Hh / 2 - 4);
      g.font = '800 36px "Cairo","Segoe UI",sans-serif';
      g.fillText(sub, W / 2, Hh / 2 + 52);
      const t = new THREE.CanvasTexture(c);
      t.encoding = THREE.sRGBEncoding;
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }),
      );
      m.rotation.x = -Math.PI / 2;
      m.receiveShadow = true;
      return m;
    }

    function placeLessonPallet() {
      if (typeof S === "undefined") return;
      if (!E.pad) {
        E.pad = floorSign(2.6, 1.95, "تخزين مؤقت", "TEMP STORAGE", "#f2c400", "rgba(242,196,0,.14)");
        E.pad.rotation.z = Math.PI / 2;
        E.pad.position.set(PAD.x, 0.014, PAD.z);
        S.add(E.pad);
        E.waitPad = floorSign(2.6, 1.7, "منصة انتظار", "WAITING · SORT ME", "#2fbf6a", "rgba(47,191,106,.12)");
        E.waitPad.position.set(WAIT.x, 0.014, WAIT.z);
        S.add(E.waitPad);
      }
      if (E.boxes && E.boxes.parent) E.boxes.parent.remove(E.boxes);
      const p = spot();
      E.boxes = makeBoxes(3);
      E.boxes.position.set(p.x, 0, p.z);
      S.add(E.boxes);
      unblock();
      if (typeof STATIC_OBSTACLES !== "undefined") {
        E.obs = { minX: p.x - 0.62, maxX: p.x + 0.62, minZ: p.z - 0.52, maxZ: p.z + 0.52 };
        STATIC_OBSTACLES.push(E.obs);
      }
    }
    function unblock() {
      if (E.obs && typeof STATIC_OBSTACLES !== "undefined") {
        const i = STATIC_OBSTACLES.indexOf(E.obs);
        if (i >= 0) STATIC_OBSTACLES.splice(i, 1);
      }
      E.obs = null;
    }

    /* ---------- نشرة سلامة عاجلة: نافذة بيضاء قصيرة، سطر واحد في كل مرة ----------
       اللعبة كلها تتجمد (ExtClear.frozen في حلقة game.js تجعل dt = 0) والمستودع يبقى مرئياً فوقها:
       نافذة بيضاء منخفضة بخط أسود كبير والكلمات المهمة بالأحمر. يُكتب سطر الخطأ حرفاً حرفاً مع صوت
       الطباعة، ثم يختفي ويحل محله سطر الخطر بنفس الطريقة، ثم سطر الصحيح — فيبقى ظاهراً ومعه زر
       «صحيح 👍». النقر أثناء الكتابة يكمل السطر فوراً، وEnter/Space/Escape تُقِرّ بها في النهاية. */
    function css() {
      if (document.getElementById("extw-css")) return;
      const s = document.createElement("style");
      s.id = "extw-css";
      s.textContent = `
  #extw{position:fixed;left:50%;bottom:max(10px,env(safe-area-inset-bottom,0px));z-index:9000;
    width:min(700px,94vw);transform:translateX(-50%) translateY(24px);opacity:0;visibility:hidden;pointer-events:none;
    transition:opacity .3s,transform .45s cubic-bezier(.2,.9,.3,1.25);
    font-family:"Cairo","Segoe UI",system-ui,Tahoma,sans-serif;direction:rtl}
  #extw[dir="ltr"]{direction:ltr}
  #extw.on{opacity:1;visibility:visible;pointer-events:auto;transform:translateX(-50%)}
  #extw .card{position:relative;border-radius:14px;overflow:hidden;background:#fffdf9;color:#15181c;
    box-shadow:0 20px 50px rgba(0,0,0,.45),0 0 0 2px #e03127,0 0 34px rgba(224,49,39,.25)}
  #extw .stripe{height:6px;background:repeating-linear-gradient(-45deg,#ffc400 0 12px,#1c1c1e 12px 24px);
    background-size:33.9px 100%;animation:extwRoll 1.2s linear infinite}
  @keyframes extwRoll{to{background-position:33.9px 0}}
  #extw .h{display:flex;align-items:center;gap:7px;padding:5px 11px;background:#e03127;color:#fff}
  #extw .h .sir{flex:none;display:grid;place-items:center;width:20px;height:20px;border-radius:50%;
    background:#fff;font-size:12px;box-shadow:0 0 0 0 rgba(255,255,255,.7);animation:extwPing 1.4s ease-out infinite}
  @keyframes extwPing{70%{box-shadow:0 0 0 9px rgba(255,255,255,0)}100%{box-shadow:0 0 0 0 rgba(255,255,255,0)}}
  #extw .h .ttl{font-weight:900;font-size:clamp(11px,2.7vmin,13.5px);line-height:1.3;white-space:nowrap}
  #extw .h .to{margin-inline-start:auto;flex:none;padding:1px 8px;border-radius:999px;background:rgba(0,0,0,.22);
    font-weight:800;font-size:clamp(8.5px,2vmin,10px);line-height:1.7;white-space:nowrap}
  #extw .b{display:flex;align-items:center;gap:10px;padding:9px 13px 7px}
  #extw .tag{flex:none;display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:999px;
    font-weight:900;font-size:clamp(11.5px,2.9vmin,14px);line-height:1.3;color:#fff;background:var(--c,#555);
    box-shadow:0 3px 10px rgba(0,0,0,.18)}
  #extw .tag i{font-style:normal;font-size:clamp(12px,2.9vmin,14px)}
  #extw .tx{flex:1;min-height:calc(2 * 1.5em);display:flex;align-items:center;
    font-weight:800;font-size:clamp(14.5px,3.9vmin,22px);line-height:1.5;color:#15181c;letter-spacing:.1px}
  #extw .tx em{font-style:normal;color:#d1221a;font-weight:900}
  #extw .stage{opacity:0;transform:translateY(6px);transition:opacity .22s,transform .22s;width:100%}
  #extw .stage.show{opacity:1;transform:none}
  #extw .typing::after{content:"";display:inline-block;width:2px;height:1em;margin-inline-start:3px;
    vertical-align:-.14em;background:#d1221a;animation:extwCaret .6s steps(1) infinite}
  @keyframes extwCaret{50%{opacity:0}}
  #extw .f{display:flex;align-items:center;gap:10px;padding:0 13px 10px}
  #extw .f .hint{font-weight:700;font-size:clamp(9.5px,2.2vmin,11px);line-height:1.4;color:#7d7268}
  #extw .dots{display:flex;gap:5px;align-items:center}
  #extw .dots b{width:7px;height:7px;border-radius:50%;background:#d9d2c9;transition:background .25s,transform .25s}
  #extw .dots b.on{background:#e03127;transform:scale(1.25)}
  #extw .ok{margin-inline-start:auto;display:inline-flex;align-items:center;gap:7px;border:0;cursor:pointer;
    padding:8px 22px;border-radius:999px;font-weight:900;font-size:clamp(13px,3.2vmin,16px);line-height:1;color:#06240f;
    background:linear-gradient(180deg,#5ef08a,#21bf52);box-shadow:0 8px 20px rgba(33,191,82,.35);
    opacity:0;transform:scale(.8);transition:opacity .25s,transform .35s cubic-bezier(.2,.9,.3,1.5);pointer-events:none}
  #extw .ok.show{opacity:1;transform:none;pointer-events:auto;animation:extwOk 1.6s ease-in-out infinite}
  #extw .ok:hover{filter:brightness(1.06)}
  #extw .ok:active{transform:scale(.96)}
  @keyframes extwOk{50%{box-shadow:0 8px 28px rgba(33,191,82,.65)}}
  @media (max-width:520px),(max-height:400px){
    #extw .h .to{display:none}
    #extw .b{gap:8px;padding:7px 10px 5px}
    #extw .f{padding:0 10px 8px}
  }
  @media (prefers-reduced-motion:reduce){
    #extw .stripe,#extw .h .sir,#extw .ok.show{animation:none}
    #extw,#extw .stage,#extw .ok{transition:none}
  }
  `;
      document.head.appendChild(s);
    }

    /* صوت الطباعة: نقرة قصيرة جداً لكل حرفين، ورنّة خفيفة في نهاية السطر */
    function tick(i, end) {
      if (typeof actx === "undefined" || !actx) return;
      if (typeof soundEnabled !== "undefined" && !soundEnabled) return;
      if (document.hidden) return;
      try {
        const t = actx.currentTime;
        const o = actx.createOscillator(),
          g = actx.createGain();
        o.type = end ? "triangle" : "square";
        o.frequency.setValueAtTime(end ? 760 : 1420 + (i % 3) * 150, t);
        if (end) o.frequency.exponentialRampToValueAtTime(1180, t + 0.07);
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(end ? 0.03 : 0.014, t + 0.003);
        g.gain.exponentialRampToValueAtTime(0.0005, t + (end ? 0.1 : 0.035));
        o.connect(g);
        g.connect(typeof sfxOut === "function" ? sfxOut() : actx.destination);
        o.start(t);
        o.stop(t + (end ? 0.12 : 0.045));
        o.onended = () => {
          o.disconnect();
          g.disconnect();
        };
      } catch (e) {
        /* الصوت ليس شرطاً */
      }
    }

    /* حالة النشرة: كل شيء متوقف ما دامت مفتوحة */
    const W = SH.W || (SH.W = { el: null, open: false, iv: 0, tm: 0, steps: null, i: 0, done: false, onKey: null });
    function clearTimers() {
      if (W.iv) clearInterval(W.iv);
      if (W.tm) clearTimeout(W.tm);
      W.iv = W.tm = 0;
    }
    function closeBrief() {
      clearTimers();
      if (W.onKey) {
        removeEventListener("keydown", W.onKey, true);
        W.onKey = null;
      }
      W.open = false;
      W.steps = null;
      if (W.el) W.el.classList.remove("on");
      if (typeof last !== "undefined") {
        try {
          last = performance.now(); // لا تقفز اللعبة بعد التجميد
        } catch (e) {}
      }
    }
    function typingDone() {
      W.done = true;
      const b = W.el && W.el.querySelector(".ok");
      if (b) b.classList.add("show");
      tick(0, true);
    }

    /* o (اختياري): نشرة سلامة أخرى بالأسلوب نفسه — { steps: { ar, en }, title: [ar, en], hint: [ar, en] }
       (مثلاً «معدة متوقفة أمام غرفة التجميد» في fork-park.js). بدونها: نشرة ممر الطفاية */
    function warn(o) {
      css();
      if (W.open) return;
      let el = document.getElementById("extw");
      if (!el) {
        el = document.createElement("div");
        el.id = "extw";
        el.setAttribute("role", "alertdialog");
        el.setAttribute("aria-live", "assertive");
        document.body.appendChild(el);
      }
      W.el = el;
      const en = window.I18N && I18N.lang === "en";
      el.dir = en ? "ltr" : "rtl";
      /* كل خطوة: وسم ملوّن + مقاطع النص (1 = كلمة مهمة بالأحمر) */
      const STEPS = o
        ? o.steps[en ? "en" : "ar"]
        : en
        ? [
            { k: "bad", ic: "❌", tag: "The error", c: "#e03127", seg: [["Boxes stacked on the ", 0], ["striped area", 1], [" in front of the extinguisher.", 0]] },
            { k: "warn", ic: "⏱️", tag: "The danger", c: "#f08a00", seg: [["Every second of delay ", 0], ["doubles the fire", 1], [" and puts ", 0], ["lives at risk", 1], [".", 0]] },
            { k: "good", ic: "✅", tag: "The right way", c: "#1ea34a", seg: [["Keep the extinguisher path ", 0], ["clear at all times", 1], [" — store parcels behind the yellow line.", 0]] },
          ]
        : [
            { k: "bad", ic: "❌", tag: "الخطأ", c: "#e03127", seg: [["صناديق فوق ", 0], ["المنطقة المخططة", 1], [" أمام طفاية الحريق.", 0]] },
            { k: "warn", ic: "⏱️", tag: "الخطر", c: "#f08a00", seg: [["كل ثانية تأخير ", 0], ["تضاعف النار", 1], [" وتعرّض ", 0], ["الأرواح للخطر", 1], [".", 0]] },
            { k: "good", ic: "✅", tag: "الصحيح", c: "#1ea34a", seg: [["أبقِ ممر الطفاية ", 0], ["خالياً دائماً", 1], [" — خزّن الطرود خلف الخط الأصفر.", 0]] },
          ];
      el.innerHTML = `<div class="card">
  <div class="stripe"></div>
  <div class="h"><span class="sir">⚠️</span><span class="ttl">${o ? T(o.title[0], o.title[1]) : T("تنبيه سلامة عاجل — ممر الطفاية مسدود!", "URGENT SAFETY ALERT — extinguisher path blocked!")}</span>
  <span class="to">${T("إلى جميع الموظفين", "TO ALL STAFF")}</span></div>
  <div class="b"><span class="tag"><i></i><span></span></span><div class="tx"></div></div>
  <div class="f"><span class="dots"><b></b><b></b><b></b></span>
  <span class="hint">${o ? T(o.hint[0], o.hint[1]) : T("نشرة SOP-04 · معدات الإطفاء", "Bulletin SOP-04 · Firefighting equipment")}</span>
  <button class="ok" type="button">${T("صحيح", "Understood")} <span>👍</span></button></div>
  </div>`;
      const tag = el.querySelector(".tag"),
        tagIc = tag.querySelector("i"),
        tagTx = tag.querySelector("span"),
        box = el.querySelector(".tx"),
        dots = [...el.querySelectorAll(".dots b")],
        ok = el.querySelector(".ok");
      W.steps = STEPS;
      W.i = 0;
      W.done = false;
      W.open = true;

      ok.onclick = (ev) => {
        ev.stopPropagation();
        if (!W.done) return skip();
        try {
          if (typeof snd === "function") snd("ok", 1.15);
        } catch (e) {}
        closeBrief();
      };
      el.onclick = () => {
        if (!W.done) skip();
      };
      W.onKey = (ev) => {
        if (!W.open) return;
        if (["Enter", "NumpadEnter", "Space", "Escape"].includes(ev.code)) {
          ev.preventDefault();
          ev.stopPropagation();
          if (!ev.repeat) ok.click();
        } else if (!ev.metaKey && !ev.ctrlKey) {
          ev.preventDefault();
          ev.stopPropagation();
        }
      };
      addEventListener("keydown", W.onKey, true);

      requestAnimationFrame(() => el.classList.add("on"));
      try {
        if (typeof snd === "function") snd("error");
        if (typeof vib === "function") vib([110, 70, 110]);
      } catch (e) {}

      /* كتابة سطر واحد حرفاً حرفاً، ثم اختفاؤه وظهور الذي يليه */
      let stage = null,
        spans = [],
        si = 0,
        ci = 0,
        typed = 0;
      function render(step) {
        stage = document.createElement("div");
        stage.className = "stage";
        spans = step.seg.map((p) => {
          const sp = document.createElement(p[1] ? "em" : "span");
          stage.appendChild(sp);
          return sp;
        });
        box.innerHTML = "";
        box.appendChild(stage);
        tag.style.setProperty("--c", step.c);
        tagIc.textContent = step.ic;
        tagTx.textContent = step.tag;
        dots.forEach((d, k) => d.classList.toggle("on", k <= W.i));
        si = ci = typed = 0;
        stage.classList.add("typing");
        requestAnimationFrame(() => stage.classList.add("show"));
      }
      function fillAll(step) {
        step.seg.forEach((p, k) => (spans[k].textContent = p[0]));
        stage.classList.remove("typing");
      }
      function step() {
        const st = W.steps[W.i];
        render(st);
        W.iv = setInterval(() => {
          const part = st.seg[si];
          if (!part) return;
          spans[si].textContent = part[0].slice(0, ++ci);
          if (++typed % 2 === 0) tick(typed);
          if (ci < part[0].length) return;
          si += 1;
          ci = 0;
          if (si < st.seg.length) return;
          clearTimers();
          stage.classList.remove("typing");
          tick(typed, true);
          next();
        }, 24);
      }
      function next() {
        // آخر سطر (الصحيح) يبقى ظاهراً ومعه زر الإقرار
        if (W.i >= W.steps.length - 1) {
          W.tm = setTimeout(() => W.open && typingDone(), 280);
          return;
        }
        W.tm = setTimeout(() => {
          if (!W.open) return;
          stage.classList.remove("show"); // يختفي ثم يحل محله التالي
          W.tm = setTimeout(() => {
            if (!W.open) return;
            W.i += 1;
            step();
          }, 260);
        }, 1500);
      }
      /* النقر: يكمل السطر الحالي فوراً، وإن كان مكتملاً ينتقل للذي يليه */
      function skip() {
        const st = W.steps[W.i];
        if (W.iv) {
          clearTimers();
          fillAll(st);
          tick(0, true);
          next();
          return;
        }
        clearTimers();
        if (W.i >= W.steps.length - 1) return typingDone();
        stage.classList.remove("show");
        W.tm = setTimeout(() => {
          if (!W.open) return;
          W.i += 1;
          step();
        }, 200);
      }
      step();
    }

    /* ---------- النموذج والحركات ---------- */
    /* هيئة العامل الثاني على نفس النموذج (أطلس ملمس واحد من Meshy، فلا مادة منفصلة للبشرة):
       - البشرة: بكسلات برتقالية-بنية متوسطة التشبع تُفتَّح نحو لون أفتح.
       - السترة: الأصفر العاكس (سترة الأول) يُدار إلى برتقالي عاكس فلا يشبه الأول.
       - المتانة: الجذع (عظمة Spine) أكبر ×bulk بمقياس **منتظم** والعنق والكتفان بعكسه، فيتسع الصدر والكتفان
         والذراعان والرأس بحجمهما؛ والفخذان أعرض قليلاً. المقياس المنتظم لا يُحدث «قصّاً» مع الدوران فـIK
         الذراعين على المقبض سليم. (جُرّب «نفخ» الرؤوس على الأعراف في الـshader: القميص اخترق السترة فبدت
         مبقّعة والكفّان منتفختين — أُلغي.) مقاطع الحركة فيها مسارات scale ثابتة تُحذف لهذا العامل وحده. */
    function hsv(r, g, b) {
      const mx = Math.max(r, g, b),
        mn = Math.min(r, g, b),
        d = mx - mn;
      let h = 0;
      if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h *= 60;
      if (h < 0) h += 360;
      return [h, mx ? d / mx : 0, mx / 255];
    }
    function rgbOf(h, s, v) {
      const c = v * s,
        x = c * (1 - Math.abs(((h / 60) % 2) - 1)),
        m = v - c;
      const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
      return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
    }
    // يلوّن بكسلات [from, to) من مصفوفة الصورة
    function recolor(d, from, to, look) {
      for (let i = from; i < to; i += 4) {
        const [h, sa, v] = hsv(d[i], d[i + 1], d[i + 2]);
        let o2 = null;
        if (h >= 44 && h <= 84 && sa >= 0.26 && v >= 0.5) {
          // السترة الصفراء العاكسة (سترة العامل الأول) ← برتقالية عاكسة
          // تشبع السترة الأصلية ~0.4 بإضاءة كاملة: يُرفع التشبع كي يظهر برتقالياً عاكساً لا خوخياً
          o2 = rgbOf(look.vestHue, Math.min(0.92, Math.max(0.72, sa * 1.9)), Math.min(1, v * 0.98));
        } else if (h >= 6 && h <= 40 && sa >= 0.3 && sa < 0.66 && v >= 0.16 && v <= 0.92) {
          // البشرة ← أفتح قليلاً (القميص الرمادي-البني تشبعه أقل من 0.3 فلا يتغير)
          o2 = rgbOf(h, sa * 0.88, Math.min(1, v + (1 - v) * look.skin));
        }
        if (o2) {
          d[i] = o2[0];
          d[i + 1] = o2[1];
          d[i + 2] = o2[2];
        }
      }
    }
    /* المواد تُستنسخ، وكل أطلس يُنسخ إلى canvas ويُلوَّن على دفعات (~0.5 مليون بكسل في كل إطار: الأطلس
       2048² كان يأخذ ~200ms دفعة واحدة)، ثم تُستبدل الخريطة ويُستدعى done. */
    function restyle(model, look, done) {
      const seen = new Map(),
        jobs = [];
      model.traverse((o) => {
        if (!(o.isMesh || o.isSkinnedMesh)) return;
        const mats = [].concat(o.material).map((m0) => {
          if (seen.has(m0)) return seen.get(m0);
          const m = m0.clone();
          seen.set(m0, m);
          const img = m0.map && m0.map.image;
          if (img && img.width) {
            try {
              const c = document.createElement("canvas");
              c.width = img.width;
              c.height = img.height;
              const g = c.getContext("2d", { willReadFrequently: true });
              g.drawImage(img, 0, 0);
              jobs.push({ m, m0, c, g, id: g.getImageData(0, 0, c.width, c.height), at: 0 });
            } catch (e) {
              console.warn("[ext-clear] restyle", e);
            }
          }
          return m;
        });
        o.material = Array.isArray(o.material) ? mats : mats[0];
      });
      const CHUNK = 4 * 512 * 1024;
      const step = () => {
        const j = jobs[0];
        if (!j) return done();
        const d = j.id.data,
          to = Math.min(d.length, j.at + CHUNK),
          t0 = performance.now();
        recolor(d, j.at, to, look);
        E.restyleMax = Math.max(E.restyleMax || 0, Math.round(performance.now() - t0)); // للقياس: أطول دفعة
        j.at = to;
        if (to >= d.length) {
          j.g.putImageData(j.id, 0, 0);
          const t = j.m0.map.clone();
          t.image = j.c;
          t.needsUpdate = true;
          j.m.map = t;
          jobs.shift();
        }
        setTimeout(step, 16);
      };
      step();
    }
    function load(urls) {
      if (E.loading || E.model) return;
      E.loading = true;
      const tryOne = (i) => {
        if (i >= urls.length) {
          E.loading = false;
          return;
        }
        new THREE.GLTFLoader().load(
          urls[i],
          (gltf) => {
            const model = gltf.scene;
            model.traverse((o) => {
              if (o.isMesh || o.isSkinnedMesh) {
                o.castShadow = o.receiveShadow = true;
                o.frustumCulled = false;
                [].concat(o.material).forEach((m) => {
                  if ("metalness" in m) m.metalness = 0;
                });
              }
            });
            if (cfg.look && cfg.look.bulk) {
              (gltf.animations || []).forEach((clip) => (clip.tracks = clip.tracks.filter((t) => !/\.scale$/.test(t.name))));
              const bk = cfg.look.bulk;
              model.traverse((o) => {
                if (!o.isBone) return;
                if (/Spine$/.test(o.name)) o.scale.setScalar(bk);
                else if (/(Neck|LeftShoulder|RightShoulder)$/.test(o.name)) o.scale.setScalar(1 / bk);
                else if (/UpLeg$/.test(o.name)) o.scale.setScalar(cfg.look.legs || 1);
              });
            }
            model.traverse((o) => {
              if (o.isBone && /Head$/.test(o.name) && !E.head) E.head = o;
              if (o.isBone && /LeftHand$/.test(o.name) && !E.handL) E.handL = o;
              if (o.isBone && /RightHand$/.test(o.name) && !E.handR) E.handR = o;
            });
            HQ = new THREE.Quaternion();
            UP = new THREE.Vector3(0, 1, 0);
            model.updateMatrixWorld(true);
            const box = new THREE.Box3().setFromObject(model);
            const k = H / Math.max(0.1, box.max.y - box.min.y);
            model.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
            const root = new THREE.Group();
            root.scale.setScalar(k);
            root.add(model);
            root.visible = false;
            E.mixer = new THREE.AnimationMixer(model);
            const pick = (re, not) => (gltf.animations || []).find((c) => re.test(c.name) && !(not && not.test(c.name)));
            const clips = {
              walk: pick(/walk/i, /carry|phone|text/i) || pick(/jog/i, /carry/i),
              idle: pick(/idle/i, /carry/i),
              carry: pick(/carry.*(walk|jog)|walk.*carry/i),
              pick: pick(/pick|bend|lift/i),
            };
            (gltf.animations || []).forEach((clip) =>
              clip.tracks.forEach((t) => {
                if (/Hips\.position$/.test(t.name)) {
                  const v = t.values,
                    x0 = v[0],
                    z0 = v[2];
                  for (let j = 0; j < v.length; j += 3) {
                    v[j] = x0;
                    v[j + 2] = z0;
                  }
                }
              }),
            );
            Object.keys(clips).forEach((n) => {
              if (!clips[n]) return;
              const a = E.mixer.clipAction(clips[n]);
              a.enabled = true;
              a.setEffectiveWeight(0);
              a.play();
              E.actions[n] = a;
            });
            if (!E.actions.walk) {
              E.loading = false;
              return tryOne(i + 1);
            }
            const ready = () => {
              E.root = root;
              E.model = model;
              E.k = k;
              S.add(root);
              E.jack = makeJack();
              E.jack.visible = false;
              S.add(E.jack);
              E.loading = false;
            };
            // الهيئة الأخرى تُلوَّن على دفعات عبر عدة إطارات (لا توقف في منتصف الوردية)، ولا يدخل المشهد قبل اكتمالها
            if (cfg.look) {
              const t0 = performance.now();
              restyle(model, cfg.look, () => {
                E.restyleMs = Math.round(performance.now() - t0); // للقياس: المدة الكلية على دفعات
                ready();
              });
            } else ready();
          },
          undefined,
          () => tryOne(i + 1),
        );
      };
      tryOne(0);
    }
    function play(n, ts) {
      const a = E.actions[n] || E.actions.walk;
      if (!a) return;
      a.setEffectiveTimeScale(ts === undefined ? 1 : ts);
      if (E.cur === a) return;
      if (E.cur) {
        a.reset().setEffectiveWeight(1).play();
        a.crossFadeFrom(E.cur, 0.25, true);
      } else a.setEffectiveWeight(1);
      E.cur = a;
    }
    // اليدان على مقبض العربة أو تحملان صندوقاً: مشية الحمل الثقيل (الذراعان أمام الصدر)
    const pushAnim = () => (E.actions.carry ? "carry" : "walk");
    // اليدان مشغولتان بطرد محمول (مشية الحمل). مع العربة يمشي مشية عادية ويداه على المقبض (armIK)
    const busyHands = () => !!E.carryItem;

    /* ---------- منفّذ الخطوات ---------- */
    const fwd = () => ({ x: Math.sin(E.yaw), z: Math.cos(E.yaw) });
    function syncJack() {
      if (!E.jack || !E.jackOn) return;
      const f = fwd();
      E.jack.visible = true;
      E.jack.position.set(E.x + f.x * JACK_OFF, 0, E.z + f.z * JACK_OFF);
      E.jack.rotation.y = E.yaw;
    }
    function turnToward(want, dt, rate) {
      let dy = want - E.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      E.yaw += dy * Math.min(1, dt * (rate || 6));
      return Math.abs(dy) < 0.05;
    }
    const angDiff = (a, b) => {
      let d = a - b;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      return Math.abs(d);
    };
    /* ---------- الإحساس بما حوله ----------
       كل ما هو صلب على الأرض: العوائق الثابتة، الأعمدة، الرافعة المتوقفة، الطرود على الأرض (ومنها الطرد الثقيل)،
       والأشخاص (اللاعب، الفتّان، الموظف المتجول، عامل النظافة، المفتش). ما حول هدف الخطوة الأخير لا يُحسب
       (المنصة التي سيرفعها، أو منصة الانتظار التي يضع عليها الطرود). */
    const IN = { minX: -33.6, maxX: 33.6, minZ: -11.5, maxZ: 10.6 }; // أرضية المستودع حتى حافة الحزام (عائق الحزام يبدأ من z = 10.6)
    function people() {
      const out = [];
      if (typeof px !== "undefined" && !(typeof FD !== "undefined" && FD.on)) out.push({ x: px.x, z: px.z, r: 0.5, who: "player" });
      if (typeof fk !== "undefined" && typeof FD !== "undefined" && FD.on) out.push({ x: fk.position.x, z: fk.position.z, r: 1.9, who: "forklift" });
      for (const o of [window.Reporter && Reporter.state, window.AmbientStaff && AmbientStaff.state]) if (o && o.shown) out.push({ x: o.x, z: o.z, r: 0.45, who: "staff" });
      if (window.Janitor && Janitor.solids) for (const j of Janitor.solids()) out.push({ x: j.x, z: j.z, r: j.r, who: "staff" });
      if (typeof inspector !== "undefined" && inspector.active && inspector.g && inspector.g.visible) out.push({ x: inspector.g.position.x, z: inspector.g.position.z, r: 0.6, who: "staff" });
      // الزميل الآخر وعربته (مقدمة العربة والمنصة عليها)
      const m = mate();
      if (m && m.shown) {
        out.push({ x: m.x, z: m.z, r: 0.5, who: "staff" });
        if (m.jackOn && m.jack) {
          const fx = Math.sin(m.yaw),
            fz = Math.cos(m.yaw);
          out.push({ x: m.x + fx * JACK_OFF, z: m.z + fz * JACK_OFF, r: 0.55, who: "staff" });
          out.push({ x: m.x + fx * (JACK_OFF + FORK_C), z: m.z + fz * (JACK_OFF + FORK_C), r: 0.7, who: "staff" });
        }
      }
      return out;
    }
    function solidAt(x, z, r, goal, ppl) {
      // عَلِق طويلاً (مثلاً عند الباب بقرب منطقة التجمع): يمرّ ثوانيَ قليلة عبر الأجسام ولا يتجمد إلى الأبد
      const gh = E.ghostUntil > E.clock;
      const ign = (ox, oz) => goal && Math.hypot(ox - goal.x, oz - goal.z) < goal.r;
      if ((x < IN.minX + r || x > IN.maxX - r || z < IN.minZ + r || z > IN.maxZ - r) && Math.abs(z - 6) > 2.2) return "wall";
      // ممر باب الرصيف (z≈6 عند الجدارين): فيه حاجز خفي يمنع اللاعب من الخروج، والعامل يدخل ويخرج منه
      const doorLane = Math.abs(x) > 29.9 && Math.abs(z - 6) < 1.3;
      if (gh) return null;
      if (typeof STATIC_OBSTACLES !== "undefined" && !doorLane)
        for (const o of STATIC_OBSTACLES)
          if (x + r > o.minX && x - r < o.maxX && z + r > o.minZ && z - r < o.maxZ && !ign((o.minX + o.maxX) / 2, (o.minZ + o.maxZ) / 2)) return "static";
      if (typeof BOLLARDS !== "undefined") for (const b of BOLLARDS) if (Math.hypot(x - b.x, z - b.z) < r + b.r) return "static";
      if (typeof fk !== "undefined" && !(typeof FD !== "undefined" && FD.on) && Math.abs(x - fk.position.x) < 1.25 + r && Math.abs(z - fk.position.z) < 1.25 + r) return "static";
      if (typeof items !== "undefined")
        for (const it of items) {
          if (it.st === "held" || it.st === "lifting" || it.st === "belt" || it.st === "helper" || it === E.carryItem) continue;
          if (!it.m || it.m.position.y > 1.6) continue; // على رف أو في الهواء
          const h = it.data && it.data.isHeavy ? 0.95 : 0.55;
          if (Math.abs(x - it.m.position.x) < h + r && Math.abs(z - it.m.position.z) < h + r && !ign(it.m.position.x, it.m.position.z)) return "box";
        }
      for (const a of ppl || []) if (Math.hypot(x - a.x, z - a.z) < r + a.r) return a.who;
      return null;
    }
    // هل الاتجاه yaw خالٍ لمسافة len؟ (جسده، ومعه العربة والمنصة أمامه إن كان يدفعها)
    function headingFree(yaw, len, goal, ppl) {
      const fx = Math.sin(yaw),
        fz = Math.cos(yaw);
      const r = E.jackOn ? 0.62 : 0.4;
      const lead = E.jackOn ? JACK_OFF + FORK_C : 0.25; // أول نقطة فحص: مقدمة العربة أو صدره
      for (let d = lead; d <= lead + len + 1e-3; d += 0.45) {
        const hit = solidAt(E.x + fx * d, E.z + fz * d, r, goal, ppl);
        if (hit) return hit;
      }
      return null;
    }
    const OFFS = [0, 0.28, -0.28, 0.56, -0.56, 0.85, -0.85, 1.15, -1.15, 1.45, -1.45];
    // يختار أقرب اتجاه خالٍ لاتجاه الهدف، ويثبت على الجهة التي اختارها (لا يتردد يميناً ويساراً)
    function steer(want, dist, goal) {
      const ppl = people();
      const look = Math.min(E.jackOn ? 2.4 : 1.8, Math.max(0.3, dist - (goal ? 0.2 : 0)));
      const first = headingFree(want, look, goal, ppl);
      if (!first) {
        E.side = 0;
        return { yaw: want, hit: null };
      }
      const side = E.side || 0;
      for (let k = 1; k < OFFS.length; k += 2) {
        for (const sgn of side >= 0 ? [1, -1] : [-1, 1]) {
          const off = OFFS[k] * sgn;
          if (!headingFree(want + off, look, goal, ppl)) {
            E.side = sgn;
            return { yaw: want + off, hit: first };
          }
        }
      }
      return { yaw: want, hit: first, stuck: true };
    }
    // ينظر برأسه إلى من يمرّ بقربه (اللاعب أو زميل)، كما يفعل الناس
    function headLook(dt) {
      if (!E.head) return;
      let best = null,
        bd = 4.2;
      for (const a of people()) {
        if (a.who === "forklift") continue;
        const d = Math.hypot(a.x - E.x, a.z - E.z);
        if (d < bd && d > 0.4) {
          bd = d;
          best = a;
        }
      }
      let want = 0;
      if (best) {
        let rel = Math.atan2(best.x - E.x, best.z - E.z) - E.yaw;
        while (rel > Math.PI) rel -= Math.PI * 2;
        while (rel < -Math.PI) rel += Math.PI * 2;
        if (Math.abs(rel) < 1.9) want = Math.max(-0.9, Math.min(0.9, rel));
      }
      E.look += (want - E.look) * Math.min(1, dt * 4);
      if (Math.abs(E.look) > 0.01) {
        HQ.setFromAxisAngle(UP, E.look);
        E.head.quaternion.premultiply(HQ);
      }
    }
    /* مسكة المقبض: العارضة في مكان ثابت أمام العامل بارتفاع خصره تقريباً (محسوب من طول ذراعيه)، والمقبض
       يميل إليها من أعلى المضخة. فوق حركة المشي العادية نثني الذراعين (IK بعظمتين) حتى تقبض الكفّان على
       طرفي العارضة، والمرفقان إلى الأسفل والخارج كما يدفع الناس عربة المنصات. */
    const ARM = { ok: false, gripY: 1.9, gripF: 0.62, half: 0.21, L: null, R: null };
    const V = {};
    function armSetup() {
      if (ARM.ok || !E.model || !E.root) return;
      const find = (re) => {
        let b = null;
        E.model.traverse((o) => {
          if (!b && o.isBone && re.test(o.name)) b = o;
        });
        return b;
      };
      ARM.L = { up: find(/LeftArm$/), fo: find(/LeftForeArm$/), ha: find(/LeftHand$/), s: 1 };
      ARM.R = { up: find(/RightArm$/), fo: find(/RightForeArm$/), ha: find(/RightHand$/), s: -1 };
      ["a", "b", "c", "t", "p", "u", "v", "w"].forEach((k) => (V[k] = new THREE.Vector3()));
      V.q = new THREE.Quaternion();
      V.q2 = new THREE.Quaternion();
      if (!ARM.L.up || !ARM.L.fo || !ARM.L.ha || !ARM.R.up || !ARM.R.fo || !ARM.R.ha) return;
      // أبعاد الذراع والكتف في وضع الوقوف (بوحدات المشهد)
      const prev = { x: E.root.position.x, y: E.root.position.y, z: E.root.position.z, r: E.root.rotation.y };
      E.root.position.set(0, 0, 0);
      E.root.rotation.y = 0;
      E.root.updateMatrixWorld(true);
      ARM.L.up.getWorldPosition(V.a);
      ARM.L.fo.getWorldPosition(V.b);
      ARM.L.ha.getWorldPosition(V.c);
      const len = V.a.distanceTo(V.b) + V.b.distanceTo(V.c);
      ARM.gripY = V.a.y - 0.58 * len; // اليدان تحت الكتفين قليلاً عند الخصر
      ARM.gripF = Math.max(0.5, Math.sqrt(Math.max(0, (0.9 * len) ** 2 - (0.58 * len) ** 2))); // أمامه بما يُبقي المرفقين مثنيين قليلاً
      ARM.half = Math.max(0.14, Math.min(0.26, Math.abs(V.a.x) * 0.55));
      E.root.position.set(prev.x, prev.y, prev.z);
      E.root.rotation.y = prev.r;
      E.root.updateMatrixWorld(true);
      ARM.ok = true;
    }
    // المقبض نفسه: من أعلى المضخة حتى العارضة (موضعها ثابت بالنسبة للعامل، والعربة أمامه على مسافة JACK_OFF)
    function fitTiller() {
      const T = E.jack && E.jack.userData.tiller;
      if (!T) return;
      const dz = ARM.gripF - (JACK_OFF - 0.05),
        dy = Math.max(0.4, ARM.gripY - 0.6);
      const len = Math.hypot(dz, dy);
      T.tiller.position.x = 0;
      T.tiller.rotation.x = Math.atan2(dz, dy);
      T.bar.scale.y = len;
      T.bar.position.y = len / 2;
      T.grip.position.y = len;
      T.loop.position.y = len - 0.02;
      T.grip.scale.x = ARM.half * 2 + 0.2;
    }
    // يدير عظمة بدوران في فضاء العالم
    function rotWorld(bone, q) {
      bone.getWorldQuaternion(V.q2);
      V.q2.premultiply(q);
      const pq = new THREE.Quaternion();
      bone.parent.getWorldQuaternion(pq);
      bone.quaternion.copy(pq.invert().multiply(V.q2));
      bone.updateMatrixWorld(true);
    }
    function solveArm(A, tx, ty, tz, px_, py_, pz_) {
      const { up, fo, ha } = A;
      up.getWorldPosition(V.a);
      fo.getWorldPosition(V.b);
      ha.getWorldPosition(V.c);
      V.t.set(tx, ty, tz);
      const l1 = V.a.distanceTo(V.b),
        l2 = V.b.distanceTo(V.c);
      const d = Math.min(l1 + l2 - 1e-3, Math.max(Math.abs(l1 - l2) + 1e-3, V.a.distanceTo(V.t)));
      // ١) ثني المرفق إلى الزاوية التي تجعل الكف على بعد d من الكتف
      V.u.subVectors(V.a, V.b).normalize();
      V.v.subVectors(V.c, V.b).normalize();
      const cur = Math.acos(Math.max(-1, Math.min(1, V.u.dot(V.v))));
      const want = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2))));
      V.w.crossVectors(V.u, V.v);
      if (V.w.lengthSq() < 1e-8) V.w.set(1, 0, 0);
      V.w.normalize();
      V.q.setFromAxisAngle(V.w, want - cur);
      rotWorld(fo, V.q);
      // ٢) توجيه الذراع كلها نحو الهدف
      ha.getWorldPosition(V.c);
      V.u.subVectors(V.c, V.a).normalize();
      V.v.subVectors(V.t, V.a).normalize();
      V.q.setFromUnitVectors(V.u, V.v);
      rotWorld(up, V.q);
      // ٣) لفّ الذراع حول محورها حتى يتجه المرفق نحو الأسفل والخارج
      fo.getWorldPosition(V.b);
      V.p.set(px_, py_, pz_);
      const ax = V.v; // محور الكتف ← الهدف
      const proj = (out, pt) => {
        out.subVectors(pt, V.a);
        out.sub(V.w.copy(ax).multiplyScalar(out.dot(ax)));
        return out.normalize();
      };
      proj(V.u, V.b);
      const pole = new THREE.Vector3();
      proj(pole, V.p);
      let ang = Math.acos(Math.max(-1, Math.min(1, V.u.dot(pole))));
      if (V.w.crossVectors(V.u, pole).dot(ax) < 0) ang = -ang;
      if (isFinite(ang)) {
        V.q.setFromAxisAngle(ax, ang);
        rotWorld(up, V.q);
      }
    }
    /* حمل الطرد باليدين (مساعدة الحزام): الكفّان على جانبي الطرد عند أسفل الصدر والمرفقان
       للخارج والأسفل — كان الطرد يطفو أمامه والذراعان تؤديان حركة المشي، فيبدو المنظر غريباً.
       موضع الطرد نفسه يُحسب من قياسات ذراع العامل (armSetup) لا برقم ثابت. */
    const CARRY = { f: 0.62, y: 0.2, pad: 0.1 };
    function carryPoint(out) {
      armSetup();
      const f = fwd();
      const fwdD = ARM.ok ? ARM.gripF * CARRY.f + 0.3 : 0.9;
      const y = ARM.ok ? ARM.gripY + CARRY.y : 1.55;
      out.x = E.x + f.x * fwdD;
      out.z = E.z + f.z * fwdD;
      out.y = y;
      return out;
    }
    function carryHalf() {
      const it = E.carryItem;
      const w = it && it.m ? (it.m.scale.x || 1) * 0.68 : 0.6;
      return w + CARRY.pad;
    }
    const CP = { x: 0, y: 0, z: 0 };
    function armIKCarry() {
      if (!E.carryItem || E.jackOn) return;
      armSetup();
      if (!ARM.ok) return;
      const f = fwd(),
        lx = f.z,
        lz = -f.x;
      E.root.updateMatrixWorld(true);
      carryPoint(CP);
      const half = carryHalf();
      for (const A of [ARM.L, ARM.R]) {
        const sx = A.s * half;
        A.up.getWorldPosition(V.a);
        const ox = A.s * 0.55;
        solveArm(A, CP.x + lx * sx, CP.y, CP.z + lz * sx, V.a.x + lx * ox - f.x * 0.35, V.a.y - 1.15, V.a.z + lz * ox - f.z * 0.35);
      }
    }
    function armIK() {
      if (!E.jackOn) return;
      armSetup();
      if (!ARM.ok) return;
      const f = fwd(),
        lx = f.z,
        lz = -f.x; // يسار العامل (yaw = 0 ⇒ ينظر إلى +z ويساره +x)
      E.root.updateMatrixWorld(true);
      for (const A of [ARM.L, ARM.R]) {
        // الكف اليسرى على الطرف الأيسر من العارضة واليمنى على الأيمن
        const sx = A.s * ARM.half;
        const gx = E.x + f.x * ARM.gripF + lx * sx,
          gz = E.z + f.z * ARM.gripF + lz * sx;
        // قطب المرفق: خلف الكتف وإلى الخارج والأسفل
        A.up.getWorldPosition(V.a);
        const ox = A.s * 0.8;
        solveArm(A, gx, ARM.gripY, gz, V.a.x + lx * ox - f.x * 0.5, V.a.y - 1.2, V.a.z + lz * ox - f.z * 0.5);
      }
    }
    let HQ = null,
      UP = null;

    const ACC = 2.4,
      DEC = 3.6;
    const acc = () => (E.rush ? ACC * 1.8 : ACC);
    function stepWalk(s, dt) {
      const p = s.path[0];
      if (!p) return true;
      const dx = p.x - E.x,
        dz = p.z - E.z,
        d = Math.hypot(dx, dz);
      const back = !!s.back;
      const last = s.path.length === 1;
      const fin = s.path[s.path.length - 1];
      const full = (E.jackOn ? PUSH : E.carryItem ? WALK * 0.85 : WALK) * (back ? 0.6 : 1) * (E.rush ? 1.8 : 1);
      // ما حول الهدف الأخير لا يعيقه (يقترب منه عمداً)
      const goal = { x: fin.x, z: fin.z, r: E.jackOn ? 2.6 : 1.1 };
      let want = back ? Math.atan2(-dx, -dz) : Math.atan2(dx, dz);
      let target = full;
      let st = null;
      if (!back && d > 0.25) {
        st = steer(want, d, goal);
        if (st.stuck) {
          // لا منفذ: يتوقف ويفسح، وبعد 3.5 ث يكمل ببطء (لا يعلق إلى الأبد)
          E.blockedT += dt;
          if (E.blockedT < 3.5) target = 0;
          else target = full * 0.35;
          if (E.blockedT > 5) E.blockedT = 0;
        } else {
          E.blockedT = 0;
          want = st.yaw;
          if (st.hit) target *= 0.7; // يبطئ وهو يلتف حول العائق
        }
      }
      // يستدير نحو الاتجاه المطلوب (العربة أبطأ في الاستدارة)
      if (d > 0.05) turnToward(want, dt, (E.jackOn ? 3 : 6.5) * (E.rush ? 1.6 : 1));
      const off = angDiff(want, E.yaw);
      // لا يتقدم وظهره أو جنبه للهدف: يخفّ تقدمه كلما زاد فرق الزاوية، ويستدير في مكانه إن كان كبيراً
      target *= Math.max(0, Math.cos(Math.min(Math.PI / 2, off * (E.jackOn ? 1.6 : 1.25))));
      // يهدّئ قبل نقطة التوقف الأخيرة
      if (last) target = Math.min(target, Math.sqrt(2 * DEC * d) + 0.15);
      E.v = E.v + Math.max(-DEC * dt, Math.min(acc() * dt, target - E.v));
      if (E.v < 0) E.v = 0;
      const step = E.v * dt;
      if (d <= Math.max(step, 0.06)) {
        E.x = p.x;
        E.z = p.z;
        s.path.shift();
        if (!s.path.length) E.v *= 0.4;
      } else if (step > 0) {
        // يمشي حيث يتجه وجهه (منحنى طبيعي)، وقرب النقطة يتجه إليها مباشرة
        let ux, uz;
        if (back || d < 0.6) {
          ux = dx / d;
          uz = dz / d;
        } else {
          const f = fwd();
          ux = f.x;
          uz = f.z;
        }
        const nx = E.x + ux * step,
          nz = E.z + uz * step;
        // لا يدخل جسماً صلباً أبداً (الطرد الثقيل مثلاً)؛ الأشخاص يفسح لهم steer
        if (back || !solidAt(nx, nz, 0.34, goal, null)) {
          E.x = nx;
          E.z = nz;
        } else E.v = 0;
      }
      // المشية تتبع السرعة الفعلية: لا انزلاق للقدمين ولا خطوات في الهواء
      const k = full > 0 ? (E.v / full) * (E.rush ? 1.8 : 1) : 0; // مع الاستعجال تتسارع الخطوات أيضاً
      if (busyHands()) play(pushAnim(), Math.max(back ? 0 : 0.12, k) * (back ? -0.8 : 1));
      else if (E.v < (E.cur === E.actions.walk ? 0.12 : 0.22) && off > 0.35) play("walk", 0.45); // يستدير بخطوات قصيرة
      else if (E.v < (E.cur === E.actions.walk ? 0.12 : 0.22)) play("idle", 1);
      else play("walk", Math.max(0.35, k) * (back ? -0.8 : 1));
      syncJack();
      return !s.path.length;
    }
    function runStep(s, dt) {
      if (s.t === "walk") return stepWalk(s, dt);
      if (s.t === "turn") {
        // يستدير بخطوات قصيرة، لا انزلاقاً وهو واقف
        const left = angDiff(s.yaw, E.yaw);
        play(left > 0.15 ? "walk" : "idle", left > 0.15 ? 0.45 : 1);
        turnToward(s.yaw, dt, E.rush ? 7 : 4);
        syncJack();
        return angDiff(s.yaw, E.yaw) < 0.06;
      }
      if (s.t === "wait") {
        s.left = (s.left === undefined ? s.s * (E.rush ? 0.5 : 1) : s.left) - dt;
        if (s.anim) play(s.anim, 1);
        else play(busyHands() ? pushAnim() : "idle", busyHands() ? 0 : 1);
        syncJack();
        return s.left <= 0;
      }
      if (s.t === "until") {
        s.left = (s.left === undefined ? s.timeout : s.left) - dt;
        play("idle", 1);
        if (s.face !== undefined) turnToward(s.face, dt, 5);
        return s.cond() || s.left <= 0;
      }
      if (s.t === "fn") {
        s.f();
        return true;
      }
      return true;
    }
    function startJob(kind, steps) {
      E.job = { kind, steps };
      E.blockedT = 0;
      // منطقة التخزين محجوزة له حتى ينهي مهمته (الزميل لا يذهب إليها في الوقت نفسه)
      if (kind === "deliver" || kind === "collect" || kind === "lesson") SH.padRes = E;
      // المهام المطلوبة منه (نقل مخالفة أو إخلاء ممر الطفاية) تُنفَّذ مسرعاً، لا بخطو هادئ
      if (kind === "move" || kind === "lesson") E.rush = true;
    }
    function appear(at, yaw, withJack) {
      E.x = at.x;
      E.z = at.z;
      E.yaw = yaw;
      E.v = 0;
      E.side = 0;
      E.root.visible = true;
      E.shown = true;
      E.jackOn = !!withJack;
      if (E.jack) E.jack.visible = !!withJack;
      armSetup();
      fitTiller();
      syncJack();
    }
    function vanish() {
      if (E.root) E.root.visible = false;
      E.shown = false;
      E.jackOn = false;
      if (E.jack) E.jack.visible = false;
      E.job = null;
      E.rush = false;
      if (SH.padRes === E) SH.padRes = null;
    }
    // يرفع منصة على الشوكتين فتتبع العربة، ويُنزلها في مكانها
    function liftOnto(load) {
      E.jack.attach(load);
      load.position.set(0, 0.08, FORK_C);
      load.rotation.set(0, 0, 0);
    }
    function lowerAt(load) {
      S.attach(load);
      load.position.y = 0;
    }

    /* ---------- الأعمال ---------- */
    // ١) درس الطفاية: عربة فارغة من الباب الأيسر ← تحت المنصة ← رفع ← تراجع ← منطقة التخزين ← خروج
    function lessonJob() {
      const p = spot();
      const under = p.z + JACK_OFF + FORK_C; // موقف العامل حين تكون الشوكتان تحت المنصة تماماً
      startJob("lesson", [
        {
          t: "fn",
          f: () => {
            appear(DOOR_L, Math.PI / 2, true);
            E.rush = true; // الحريق قائم: يُخلي الممر بسرعة
          },
        },
        { t: "walk", path: [{ x: -31.5, z: 6 }, { x: -26.3, z: 6 }, { x: p.x, z: 1.2 }, { x: p.x, z: under + 1.4 }] },
        { t: "turn", yaw: Math.PI },
        { t: "walk", path: [{ x: p.x, z: under }] }, // تنزلق الشوكتان تحت المنصة
        { t: "wait", s: 0.9 }, // يضخ المقبض ليرفع
        {
          t: "fn",
          f: () => {
            unblock();
            liftOnto(E.boxes);
          },
        },
        { t: "walk", back: true, path: [{ x: p.x, z: -6.2 }] },
        { t: "walk", path: [{ x: -24.6, z: 0.5 }, { x: -26.0, z: 5.6 }, { x: PAD.x + JACK_OFF + FORK_C + 0.4, z: PAD.z }] },
        { t: "turn", yaw: -Math.PI / 2 },
        { t: "walk", path: [{ x: PAD.x + JACK_OFF + FORK_C, z: PAD.z }] },
        { t: "wait", s: 0.7 },
        {
          t: "fn",
          f: () => {
            lowerAt(E.boxes);
            E.padLoad = E.boxes;
            E.lessonDone = true;
            E.rush = false;
            try {
              if (typeof toast === "function") toast("✅ " + T("أُخلي ممر الطفاية — المنصة في منطقة التخزين المؤقت", "Extinguisher path cleared — the pallet is in temporary storage"), "#69f0ae", 2200);
            } catch (e) {}
          },
        },
        { t: "walk", back: true, path: [{ x: PAD.x + JACK_OFF + FORK_C + 2.2, z: PAD.z }] },
        { t: "walk", path: [{ x: -27.6, z: 5.2 }, { x: -31.5, z: 6 }, DOOR_L] },
        { t: "fn", f: vanish },
      ]);
    }
    // ٣أ) يُدخل منصة محمّلة من الباب الأيمن إلى منطقة التخزين ثم يخرج من الأيسر
    function deliverJob() {
      const load = makeBoxes(2 + ((Math.random() * 3) | 0));
      S.add(load);
      startJob("deliver", [
        {
          t: "fn",
          f: () => {
            appear(DOOR_R, -Math.PI / 2, true);
            liftOnto(load);
          },
        },
        { t: "walk", path: [{ x: 31, z: 6 }, { x: 25, z: 4.2 }, { x: -22, z: 4.2 }, { x: -24.5, z: 7.2 }, { x: PAD.x + JACK_OFF + FORK_C + 0.4, z: PAD.z }] },
        { t: "turn", yaw: -Math.PI / 2 },
        { t: "walk", path: [{ x: PAD.x + JACK_OFF + FORK_C, z: PAD.z }] },
        { t: "wait", s: 0.7 },
        {
          t: "fn",
          f: () => {
            lowerAt(load);
            E.padLoad = load;
          },
        },
        { t: "walk", back: true, path: [{ x: PAD.x + JACK_OFF + FORK_C + 2.2, z: PAD.z }] },
        { t: "walk", path: [{ x: -27.6, z: 5.2 }, { x: -31.5, z: 6 }, DOOR_L] },
        { t: "fn", f: vanish },
      ]);
    }
    // ٣ب) يأخذ المنصة من منطقة التخزين ويخرجها من الباب الأيمن
    function collectJob() {
      const load = E.padLoad;
      startJob("collect", [
        { t: "fn", f: () => appear(DOOR_L, Math.PI / 2, true) },
        { t: "walk", path: [{ x: -31.5, z: 6 }, { x: -27.6, z: 5.2 }, { x: PAD.x + JACK_OFF + FORK_C + 2.2, z: PAD.z }] },
        { t: "turn", yaw: -Math.PI / 2 },
        { t: "walk", path: [{ x: PAD.x + JACK_OFF + FORK_C, z: PAD.z }] },
        { t: "wait", s: 0.8 },
        {
          t: "fn",
          f: () => {
            liftOnto(load);
            if (E.padLoad === load) E.padLoad = null;
          },
        },
        { t: "walk", back: true, path: [{ x: PAD.x + JACK_OFF + FORK_C + 2.4, z: PAD.z }] },
        { t: "walk", path: [{ x: -24.5, z: 7.2 }, { x: -22, z: 4.2 }, { x: 25, z: 4.2 }, { x: 31, z: 6 }, DOOR_R] },
        {
          t: "fn",
          f: () => {
            if (load.parent) load.parent.remove(load);
            if (E.boxes === load) E.boxes = null;
            vanish();
          },
        },
      ]);
    }
    /* بلاغ اللاعب عن مخالفة تحتاج نقلاً (hazards.js): العامل بالعربة يرفع المنصة من مكانها ويخرج بها من الباب */
    function moveHazard(hz, done) {
      if (!E.root || !E.jack || E.job || E.queue.length || !hz || !hz.g || E.ghostUntil > E.clock) return false;
      const sf = typeof fire !== "undefined" && fire && (fire.active || fire.keypad);
      if (sf || E.alarm) return false;
      const load = hz.g;
      const right = hz.x > 0;
      const door = right ? DOOR_R : DOOR_L;
      if (doorBusy(door)) return false; // الزميل في ممر الباب: يُعاد الطلب بعد قليل (hazards.js يكرر المحاولة)
      const lane = right ? 1 : -1;
      const sx = Math.max(-35, Math.min(35, hz.x + JACK_OFF + FORK_C));
      const z0 = Math.max(-9, Math.min(9, hz.z));
      startJob("move", [
        { t: "fn", f: () => appear(door, right ? -Math.PI / 2 : Math.PI / 2, true) },
        { t: "walk", path: [{ x: lane * 31, z: 6 }, { x: lane * 25, z: 4.2 }, { x: sx + 2.2, z: 4.2 }, { x: sx + 2.2, z: z0 }] },
        { t: "turn", yaw: -Math.PI / 2 },
        { t: "walk", path: [{ x: sx, z: z0 }] },
        { t: "wait", s: 0.8 },
        { t: "fn", f: () => liftOnto(load) },
        { t: "walk", back: true, path: [{ x: sx + 2.4, z: z0 }] },
        { t: "walk", path: [{ x: sx + 2.4, z: 4.2 }, { x: lane * 25, z: 4.2 }, { x: lane * 31, z: 6 }, door] },
        {
          t: "fn",
          f: () => {
            if (load.parent) load.parent.remove(load);
            vanish();
            if (done) done();
          },
        },
      ]);
      return true;
    }

    /* بلاغ مبكر (طلب المستخدم 06/12): الموظف يكتشف المنصة أمام الطفاية قبل أي حريق ويطلب نقلها —
       ✋ بقربها أو النقر على الصناديق. +50 مرة واحدة في الوردية، ونفس نشرة «ممر الطفاية مسدود»، ثم يأتي
       عامل الشحن وينقلها كما في الدرس. بعد اندلاع الحريق لا نقاط: يبقى السلوك القديم (النشرة عند الاتجاه للطفاية).
       بلا تلميح وبلا خصم إن لم يُبلَّغ عنها: الحريق لا يقع في كل وردية. */
    const REPORT_PTS = 50,
      REPORT_R = 3.2;
    function canReport() {
      if (E.warned || !E.obs || !E.boxes || E.fireSeen || W.open) return false;
      if (typeof run === "undefined" || !run) return false;
      if (window.SmallFire && (SmallFire.active || SmallFire.holding())) return false;
      if (typeof fire !== "undefined" && fire && (fire.active || fire.keypad)) return false;
      return true;
    }
    function report() {
      E.warned = true;
      E.reported = true;
      if (typeof score !== "undefined") score += REPORT_PTS;
      try {
        if (typeof snd === "function") snd("ship");
        if (typeof spawnFloatTag === "function") spawnFloatTag("+" + REPORT_PTS + " 🧯", "#ffd54a", "big");
        if (typeof hud === "function") hud();
      } catch (e) {}
      warn();
      E.queue.push("lesson");
    }
    function act() {
      if (!canReport() || typeof px === "undefined") return false;
      if (typeof held !== "undefined" && held) return false;
      const s = spot();
      if (Math.hypot(px.x - s.x, px.z - s.z) > REPORT_R) return false;
      report();
      return true;
    }
    let ray = null,
      ndc = null;
    function onPointer(e) {
      if (!canReport() || typeof R === "undefined" || typeof C === "undefined" || e.target !== R.domElement) return;
      if (!ray) {
        ray = new THREE.Raycaster();
        ndc = new THREE.Vector2();
      }
      const r = R.domElement.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, C);
      if (!ray.intersectObject(E.boxes, true).length) return;
      e.stopPropagation();
      e.preventDefault();
      report();
    }
    if (cfg.primary && typeof window !== "undefined") window.addEventListener("pointerdown", onPointer, true);

    // ٢) مساعد الحزام: يلتقط بيديه من آخر الحزام حتى 3 طرود ويضعها على منصة الانتظار
    const beltItems = () => (typeof items !== "undefined" ? items.filter((i) => i.st === "belt" && !i.data.isMys && !i.data.cao) : []);
    function nextBeltItem() {
      return beltItems()
        .filter((i) => i.m.position.x > BELT_STAND.x - 2.4 && i.m.position.x < 23.2)
        .sort((a, b) => b.m.position.x - a.m.position.x)[0];
    }
    function waitSlot(n) {
      const col = n % 3,
        row = Math.floor(n / 3) % 2;
      return { x: WAIT.x - 0.85 + col * 0.85, z: WAIT.z - 0.4 + row * 0.8 };
    }
    function dropCarried(x, z) {
      const it = E.carryItem;
      E.carryItem = null;
      if (!it || typeof items === "undefined" || items.indexOf(it) < 0) return;
      it.st = "floor";
      it.fall = true;
      it.vy = 0;
      it.ty = it.data.isFod ? 0.2 : 0.695;
      if (x !== undefined) it.m.position.set(x, it.m.position.y, z);
      it.m.rotation.set(0, 0, 0);
    }
    function helpJob() {
      E.waitSlots = 0;
      let target = null;
      const steps = [
        { t: "fn", f: () => appear(DOOR_R, -Math.PI / 2, false) },
        { t: "walk", path: [{ x: 31, z: 6 }, { x: 24, z: 8.6 }, BELT_STAND] },
      ];
      const one = () => [
        // ينتظر طرداً قريباً منه في آخر الحزام
        { t: "until", timeout: 9, face: 0, cond: () => !!(target = nextBeltItem()) && Math.abs(target.m.position.x - E.x) < 1.6 },
        {
          t: "fn",
          f: () => {
            if (!target || target.st !== "belt" || items.indexOf(target) < 0) {
              target = null;
              return;
            }
            target.st = "helper"; // لا يتحرك مع الحزام ولا يلتقطه أحد أثناء الحمل
            E.carryItem = target;
            target = null;
          },
        },
        { t: "wait", s: 0.5, anim: E.actions.pick ? "pick" : "idle" },
        {
          t: "fn",
          f: () => {
            if (!E.carryItem) return;
            const s = waitSlot(E.waitSlots++);
            E.job.steps.splice(
              1,
              0,
              { t: "walk", path: [{ x: s.x, z: s.z + 1.0 }] },
              { t: "turn", yaw: Math.PI },
              { t: "fn", f: () => dropCarried(s.x, s.z) },
              { t: "walk", path: [BELT_STAND] },
            );
          },
        },
      ];
      for (let i = 0; i < 3; i++) steps.push(...one());
      steps.push({ t: "walk", path: [{ x: 24, z: 8.6 }, { x: 31, z: 6 }, DOOR_R] }, { t: "fn", f: vanish });
      startJob("help", steps);
      if (!E.helpToast) {
        E.helpToast = true;
        try {
          if (typeof toast === "function") toast("👷 " + T("الحزام مزدحم: عامل جاء يساعدك وينقل الطرود من آخر الحزام إلى «منصة الانتظار» — افرزها أنت", "The belt is crowded: a worker is moving parcels from its end to the WAITING pad — sort them yourself"), "#8fe3ff", 3600);
        } catch (e) {}
      }
    }

    /* ---------- التحديث ---------- */
    function update(dt) {
      E.clock += dt;
      const SF = window.SmallFire;
      const fireOn = !!(SF && SF.active);
      const alarm = typeof fire !== "undefined" && (fire.active || fire.keypad);
      if (fireOn) E.fireSeen = true;
      if (!cfg.primary) return helperUpdate(dt, fireOn, alarm);

      // الدرس: التنبيه حين يتجه الموظف إلى الطفاية أثناء الحريق والمنصة ما زالت أمامها
      if (!E.warned && E.obs && fireOn && typeof px !== "undefined") {
        const s = spot();
        const d = Math.hypot(px.x - s.x, px.z - s.z);
        const closing = d < E.lastD - 0.02;
        E.lastD = d;
        if (d < NEAR_WARN || (closing && d < 13 && (!SF.holding || !SF.holding()))) {
          E.warned = true;
          warn();
          E.queue.push("lesson");
        }
      }
      // انتهى الحريق دون أن يقترب: تُخلى المنطقة أيضاً
      if (!E.warned && E.obs && E.fireSeen && !fireOn) {
        E.warned = true;
        E.queue.push("lesson");
      }

      if (!E.root) {
        // بلا نموذج: تُنقل المنصة مباشرة
        if (E.queue.indexOf("lesson") >= 0) {
          E.queue = E.queue.filter((q) => q !== "lesson");
          unblock();
          E.boxes.position.set(PAD.x, 0, PAD.z);
          E.padLoad = E.boxes;
          E.lessonDone = true;
        }
        return;
      }

      pickJob(dt, fireOn, alarm);
      work(dt, alarm);
    }

    /* عمل جديد حين يكون متفرغاً. الأول يأخذ كل شيء؛ الثاني لا يأخذ إلا والأول مشغول (helperUpdate).
       المواعيد والطابور مشتركة (SH)، فالمهمة الواحدة لا يأخذها الاثنان. */
    function pickJob(dt, fireOn, alarm) {
      if (E.job) return;
      if (E.queue.length) {
        // الطابور فيه درس الطفاية فقط: يأخذه أول متفرغ (إلا والزميل متجه إلى منطقة التخزين)
        if (!SH.padRes && E.queue.shift() === "lesson") lessonJob();
        return;
      }
      if (alarm || fireOn) return;
      E.crowdT = beltItems().length >= 7 ? E.crowdT + dt : 0;
      const m = mate();
      if (E.crowdT > 2 && E.clock >= E.nextHelp && !(m && m.job && m.job.kind === "help") && !doorBusy(DOOR_R)) {
        E.nextHelp = E.clock + 50;
        E.crowdT = 0;
        helpJob();
      } else if (E.clock >= E.nextAmbient && !E.obs && !SH.padRes) {
        // لا أعمال عادية قبل إخلاء ممر الطفاية (تبقى المنصة للدرس)، ولا والزميل متجه إلى منطقة التخزين
        const door = E.padLoad ? DOOR_L : DOOR_R;
        if (doorBusy(door)) return;
        E.nextAmbient = E.clock + 26 + Math.random() * 16; // أنشط: مهام متقاربة
        if (E.padLoad) collectJob();
        else deliverJob();
      }
    }
    // العامل الثاني: يتولى ما تبقى من المهام حين يكون الأول مشغولاً بمهمة (أو لم يُحمَّل نموذجه)
    function helperUpdate(dt, fireOn, alarm) {
      if (!E.root) return;
      const m = mate();
      if (!E.job && (!m || !m.root || m.job)) pickJob(dt, fireOn, alarm);
      else if (!E.job) E.crowdT = 0;
      work(dt, alarm);
    }
    function work(dt, alarm) {
      // إنذار الحريق الكبير: يترك ما بيده ويختفي (مثل بقية الموظفين)
      if (alarm && E.job && E.job.kind !== "lesson") {
        if (E.carryItem) dropCarried();
        if (E.jack) E.jack.children.filter((c) => c.name === "cargo-pallet").forEach((c) => c.parent.remove(c));
        vanish();
      }
      // حارس التعليق: على عمل ولا يتحرك أكثر من 5 ث → يتجاوز العوائق 3 ث
      if (E.job && E.shown) {
        if (Math.hypot(E.x - (E.wdX || 0), E.z - (E.wdZ || 0)) > 0.35) { E.wdX = E.x; E.wdZ = E.z; E.wdT = 0; }
        else if ((E.wdT = (E.wdT || 0) + dt) > 3.5) { E.wdT = 0; E.ghostUntil = E.clock + 3; }
      }
      if (E.job) {
        const s = E.job.steps[0];
        if (!s) vanish();
        else if (runStep(s, dt) && E.job) E.job.steps.shift();
      }
      if (E.shown) {
        E.root.position.set(E.x, 0, E.z);
        E.root.rotation.y = E.yaw;
        if (E.carryItem) {
          carryPoint(CP);
          E.carryItem.m.position.set(CP.x, CP.y, CP.z);
          E.carryItem.m.rotation.y = E.yaw;
        }
        if (E.mixer) E.mixer.update(dt);
        armIK();
        armIKCarry();
        headLook(dt);
      }
    }

    let lastT = 0;
    function loop(t) {
      const dt = Math.min(0.05, (t - lastT) / 1000 || 0);
      lastT = t;
      try {
        /* نشرته هو مفتوحة واللعبة متوقفة: لا يتقدم خطوة، لكن لا يتجمد في منتصفها —
           يقف وقفة هادئة منتبهاً حتى يُقِرّ اللاعب بالنشرة. */
        if (W.open) {
          if (E.shown) {
            play("idle", 1);   // الوسيط الثاني هنا سرعة المقطع لا مدة المزج
            if (E.mixer) E.mixer.update(dt);
          }
          requestAnimationFrame(loop);
          return;
        }
        if (typeof run !== "undefined" && run) update(dt);
      } catch (e) {
        console.warn("[ext-clear]", e);
      }
      requestAnimationFrame(loop);
    }

    function reset() {
      // ما يخص هذا العامل
      E.clock = 0;
      E.crowdT = 0;
      if (E.carryItem && typeof items !== "undefined" && items.indexOf(E.carryItem) >= 0) dropCarried();
      E.carryItem = null;
      E.ghostUntil = 0;
      E.wdT = 0;
      if (E.jack) E.jack.children.filter((c) => c.name === "cargo-pallet").forEach((c) => c.parent.remove(c));
      vanish();
      if (!cfg.primary) return;
      // ما يخص المستودع (مرة واحدة، من العامل الأول)
      E.warned = false;
      E.reported = false;
      E.lessonDone = false;
      E.fireSeen = false;
      E.lastD = 99;
      E.queue = [];
      E.nextAmbient = 28 + Math.random() * 12;
      E.nextHelp = 0;
      E.waitSlots = 0;
      SH.padRes = null;
      if (E.padLoad && E.padLoad.parent) E.padLoad.parent.remove(E.padLoad);
      E.padLoad = null;
      closeBrief();
      placeLessonPallet();
    }

    const api = {
      reset,
      // اللعبة كلها متوقفة ما دامت نشرة السلامة مفتوحة (تُقرأ في حلقة game.js)
      frozen: () => !!W.open,
      get state() {
        return E;
      },
      // المخالفة العشوائية «طفاية محجوبة» لا تظهر ما دامت المنصة هناك
      blocking: () => !!E.obs,
      // بلاغ مخالفة تحتاج نقلاً: الأول إن كان متفرغاً، وإلا الثاني (ExtClear2)
      moveHazard: (hz, done) => moveHazard(hz, done) || (cfg.primary && !!window.ExtClear2 && ExtClear2.moveHazard(hz, done)),
      // ✋ قرب المنصة أمام الطفاية قبل الحريق = بلاغ (+50) — يُستدعى من act() في game.js
      act,
      // للاختبار اليدوي: ExtClear._brief() يفتح نشرة السلامة فوراً
      _brief: () => warn(),
      // نشرة سلامة بالأسلوب نفسه لدروس أخرى (تجمّد اللعبة حتى «صحيح»)
      bulletin: (o) => warn(o),
      // للاختبار اليدوي: ExtClear._job('deliver' | 'collect' | 'help' | 'lesson')
      _job(k) {
        ({ deliver: deliverJob, collect: collectJob, help: helpJob, lesson: lessonJob })[k]();
      },
      // للاختبار: تقديم الزمن (ثوانٍ) بخطوات صغيرة
      _tick(sec) {
        for (let t = 0; t < sec; t += 0.05) update(0.05);
      },
    };
    if (cfg.primary) {
      const r0 = api.reset;
      api.reset = () => {
        r0();
        if (window.ExtClear2) ExtClear2.reset();
      };
    } else {
      // العامل الثاني لا يملك درساً ولا نشرة ولا بلاغاً
      delete api.act;
      delete api._brief;
      delete api.bulletin;
      api.blocking = () => false;
    }
    window[cfg.name] = api;

    const boot = () => {
      if (typeof S === "undefined" || typeof STATIC_OBSTACLES === "undefined") return setTimeout(boot, 300);
      if (cfg.primary) placeLessonPallet();
      requestAnimationFrame(loop);
      setTimeout(() => {
        const mobile = matchMedia("(pointer: coarse)").matches;
        load([mobile ? "game/models/cargo-worker-mobile.glb" : "game/models/cargo-worker.glb", "game/models/mixamo-worker.glb"]);
      }, cfg.loadAt);
    };
    boot();
  }

  makeWorker({ name: "ExtClear", primary: true, loadAt: 15000 });
  /* العامل الثاني: نفس النموذج بهيئة أخرى — أمتن (جذع وكتفان أعرض)، بشرة أفتح قليلاً، وسترة برتقالية
     بدل الصفراء؛ أبطأ بـ4% كي لا يمشيا بخطى متطابقة. يُحمَّل بعد الأول (الملف من ذاكرة المتصفح).
     height أصغر لأن تكبير الجذع يزيد القامة بعد القياس (القامة النهائية ≈ قامة الأول). */
  makeWorker({ name: "ExtClear2", primary: false, loadAt: 21000, height: 3.3, speed: 0.96, look: { bulk: 1.12, legs: 1.05, skin: 0.18, vestHue: 24 } });
})();
