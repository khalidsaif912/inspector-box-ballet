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
  const T = (a, e) => (window.I18N ? I18N.T(a, e) : a);
  const H = 3.15; // طول الموظفين في المشهد
  const WALK = 2.3; // سرعة المشي
  const PUSH = 1.8; // مع العربة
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
    nextAmbient: 50,
    nextHelp: 0,
    crowdT: 0,
    blockedT: 0,
    carryItem: null,
    waitSlots: 0,
    helpToast: false,
    loading: false,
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
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.35, 0.07), steel);
    bar.position.y = 0.67;
    bar.castShadow = true;
    tiller.add(bar);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.08, 0.08), rubber); // عريض بعرض كتفيه حيث تقع يداه
    grip.position.y = 1.35;
    tiller.add(grip);
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 6, 16, Math.PI), steel);
    loop.position.y = 1.33;
    tiller.add(loop);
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

  /* ---------- بطاقة التنبيه ---------- */
  function css() {
    if (document.getElementById("extw-css")) return;
    const s = document.createElement("style");
    s.id = "extw-css";
    s.textContent = `
#extw{position:fixed;left:50%;top:clamp(70px,13vh,140px);transform:translate(-50%,-12px) scale(.96);z-index:8800;width:min(600px,calc(100vw - 24px));
  opacity:0;transition:opacity .25s,transform .35s cubic-bezier(.2,.9,.3,1.25);pointer-events:none;font-family:"Cairo","Segoe UI",system-ui,sans-serif}
#extw.on{opacity:1;transform:translate(-50%,0) scale(1)}
#extw .c{border-radius:20px;overflow:hidden;box-shadow:0 18px 50px rgba(0,0,0,.5),0 0 0 3px #ff3b30;background:#fff8f2;color:#1b0f0c;animation:extwPulse 1s ease-in-out infinite}
@keyframes extwPulse{50%{box-shadow:0 18px 50px rgba(0,0,0,.5),0 0 0 6px #ff3b30,0 0 40px rgba(255,59,48,.55)}}
#extw .h{display:flex;align-items:center;gap:12px;padding:12px 18px;color:#fff;font-weight:900;font-size:clamp(17px,2.6vw,22px);
  background:repeating-linear-gradient(-45deg,#d92c22 0 18px,#ef3b30 18px 36px)}
#extw .h b{display:inline-grid;place-items:center;width:42px;height:42px;border-radius:50%;background:#fff;font-size:24px;flex:none}
#extw .b{padding:12px 18px 6px;font-size:clamp(14.5px,2vw,16.5px);line-height:1.75;font-weight:700}
#extw .b strong{color:#c4251c}
#extw ul{margin:6px 0 4px;padding-inline-start:20px}
#extw .f{display:flex;align-items:center;gap:10px;margin:4px 12px 12px;padding:9px 12px;border-radius:12px;background:#1b2530;color:#e9f2f8;font-weight:800;font-size:14.5px}
#extw .f i{font-style:normal;font-size:20px}
@media (prefers-reduced-motion:reduce){#extw .c{animation:none}}
`;
    document.head.appendChild(s);
  }
  let warnT = 0;
  function warn() {
    css();
    let el = document.getElementById("extw");
    if (!el) {
      el = document.createElement("div");
      el.id = "extw";
      el.setAttribute("role", "alert");
      document.body.appendChild(el);
    }
    const en = window.I18N && I18N.lang === "en";
    el.dir = en ? "ltr" : "rtl";
    el.innerHTML = `<div class="c">
<div class="h"><b>🧯</b><span>${T("ممر طفاية الحريق مسدود!", "The path to the fire extinguisher is blocked!")}</span></div>
<div class="b">${T(
      "عرقلة الوصول إلى طفاية الحريق <strong>تؤخّر الإطفاء في الثواني الأولى الحاسمة</strong>، فتنتشر النار وتتعرض الأرواح والشحنات للخطر.<ul><li>يجب أن يبقى أمام معدات الإطفاء <strong>ممر خالٍ دائماً</strong> — لا صناديق ولا منصات.</li><li>المنطقة المخططة بالأحمر أمام العمود تعني: ممنوع الوضع هنا.</li></ul>",
      "Blocking access to an extinguisher <strong>delays the first, critical seconds of firefighting</strong>, letting the fire spread and putting people and cargo at risk.<ul><li>Firefighting equipment must <strong>always keep a clear path</strong> — no boxes, no pallets.</li><li>The red-striped area in front of the post means: never place anything here.</li></ul>",
    )}</div>
<div class="f"><i>👷</i><span>${T("عامل في الطريق بعربة رفع المنصات لنقلها إلى منطقة التخزين المؤقت…", "A worker is on the way with a pallet truck to move it to temporary storage…")}</span></div>
</div>`;
    requestAnimationFrame(() => el.classList.add("on"));
    clearTimeout(warnT);
    warnT = setTimeout(() => el.classList.remove("on"), 8500);
    try {
      if (typeof snd === "function") snd("error");
    } catch (e) {}
  }

  /* ---------- النموذج والحركات ---------- */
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
          E.root = root;
          E.model = model;
          E.k = k;
          S.add(root);
          E.jack = makeJack();
          E.jack.visible = false;
          S.add(E.jack);
          E.loading = false;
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
  const busyHands = () => E.jackOn || !!E.carryItem;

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
  // من أمامه (أو أمام العربة)؟ يفسح، وإن طال الانتظار أكثر من 3 ث يكمل
  function blocked(dt) {
    const f = fwd();
    const reach = E.jackOn ? JACK_OFF + 2.1 : 0.9;
    const ax = E.x + f.x * reach,
      az = E.z + f.z * reach;
    const near = (x, z, r) => Math.hypot(x - ax, z - az) < r || (Math.hypot(x - E.x, z - E.z) < r + 0.4 && (x - E.x) * f.x + (z - E.z) * f.z > 0);
    let b = false;
    if (typeof px !== "undefined" && !(typeof FD !== "undefined" && FD.on) && near(px.x, px.z, 1.5)) b = true;
    if (!b && typeof fk !== "undefined" && typeof FD !== "undefined" && FD.on && near(fk.position.x, fk.position.z, 3.2)) b = true; // الرافعة المتوقفة لا توقفه
    const others = [window.Reporter && Reporter.state, window.AmbientStaff && AmbientStaff.state];
    if (!b) for (const o of others) if (o && o.shown && near(o.x, o.z, 1.3)) b = true;
    if (!b && window.Janitor && Janitor.solids) for (const j of Janitor.solids()) if (near(j.x, j.z, j.r + 0.8)) b = true;
    if (!b) {
      E.blockedT = 0;
      return false;
    }
    E.blockedT += dt;
    if (E.blockedT > 3.5) E.blockedT = -1.5; // يكمل 1.5 ث رغم العائق ثم يعيد الفحص
    return E.blockedT > 0;
  }
  function stepWalk(s, dt) {
    const p = s.path[0];
    if (!p) return true;
    const dx = p.x - E.x,
      dz = p.z - E.z,
      d = Math.hypot(dx, dz);
    const back = !!s.back;
    if (d > 0.05) {
      const want = back ? Math.atan2(-dx, -dz) : Math.atan2(dx, dz);
      turnToward(want, dt, E.jackOn ? 3.2 : 7);
      // بالعربة: يستدير في مكانه أولاً إن كان الفرق كبيراً
      if (E.jackOn && angDiff(want, E.yaw) > 0.5) {
        play(pushAnim(), 0.6);
        syncJack();
        return false;
      }
    }
    if (!back && blocked(dt)) {
      play(busyHands() ? pushAnim() : "idle", busyHands() ? 0 : 1);
      syncJack();
      return false;
    }
    const sp = (E.jackOn ? PUSH : E.carryItem ? WALK * 0.85 : WALK) * (back ? 0.6 : 1);
    const step = sp * dt;
    if (d <= step) {
      E.x = p.x;
      E.z = p.z;
      s.path.shift();
    } else {
      E.x += (dx / d) * step;
      E.z += (dz / d) * step;
    }
    play(busyHands() ? pushAnim() : "walk", back ? -0.8 : 1);
    syncJack();
    return !s.path.length;
  }
  function runStep(s, dt) {
    if (s.t === "walk") return stepWalk(s, dt);
    if (s.t === "turn") {
      play(E.jackOn ? pushAnim() : "idle", E.jackOn ? 0.5 : 1);
      turnToward(s.yaw, dt, 4);
      syncJack();
      return angDiff(s.yaw, E.yaw) < 0.06;
    }
    if (s.t === "wait") {
      s.left = (s.left === undefined ? s.s : s.left) - dt;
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
  }
  function appear(at, yaw, withJack) {
    E.x = at.x;
    E.z = at.z;
    E.yaw = yaw;
    E.root.visible = true;
    E.shown = true;
    E.jackOn = !!withJack;
    if (E.jack) E.jack.visible = !!withJack;
    syncJack();
  }
  function vanish() {
    if (E.root) E.root.visible = false;
    E.shown = false;
    E.jackOn = false;
    if (E.jack) E.jack.visible = false;
    E.job = null;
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
      { t: "fn", f: () => appear(DOOR_L, Math.PI / 2, true) },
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

    // عمل جديد حين يكون متفرغاً
    if (!E.job) {
      if (E.queue.length) {
        if (E.queue.shift() === "lesson") lessonJob();
      } else if (!alarm && !fireOn) {
        E.crowdT = beltItems().length >= 7 ? E.crowdT + dt : 0;
        if (E.crowdT > 2 && E.clock >= E.nextHelp) {
          E.nextHelp = E.clock + 75;
          E.crowdT = 0;
          helpJob();
        } else if (E.clock >= E.nextAmbient && !E.obs) {
          // لا أعمال عادية قبل إخلاء ممر الطفاية (تبقى المنصة للدرس)
          E.nextAmbient = E.clock + 45 + Math.random() * 30;
          if (E.padLoad) collectJob();
          else deliverJob();
        }
      }
    }
    // إنذار الحريق الكبير: يترك ما بيده ويختفي (مثل بقية الموظفين)
    if (alarm && E.job && E.job.kind !== "lesson") {
      if (E.carryItem) dropCarried();
      if (E.jack) E.jack.children.filter((c) => c.name === "cargo-pallet").forEach((c) => c.parent.remove(c));
      vanish();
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
        const f = fwd();
        E.carryItem.m.position.set(E.x + f.x * 0.9, 1.55, E.z + f.z * 0.9);
        E.carryItem.m.rotation.y = E.yaw;
      }
      if (E.mixer) E.mixer.update(dt);
    }
  }

  let lastT = 0;
  function loop(t) {
    const dt = Math.min(0.05, (t - lastT) / 1000 || 0);
    lastT = t;
    try {
      if (typeof run !== "undefined" && run) update(dt);
    } catch (e) {
      console.warn("[ext-clear]", e);
    }
    requestAnimationFrame(loop);
  }

  function reset() {
    E.warned = false;
    E.lessonDone = false;
    E.fireSeen = false;
    E.lastD = 99;
    E.queue = [];
    E.clock = 0;
    E.nextAmbient = 50 + Math.random() * 20;
    E.nextHelp = 0;
    E.crowdT = 0;
    E.carryItem = null;
    if (E.jack) E.jack.children.filter((c) => c.name === "cargo-pallet").forEach((c) => c.parent.remove(c));
    if (E.padLoad && E.padLoad.parent) E.padLoad.parent.remove(E.padLoad);
    E.padLoad = null;
    vanish();
    const el = document.getElementById("extw");
    if (el) el.classList.remove("on");
    placeLessonPallet();
  }

  window.ExtClear = {
    reset,
    get state() {
      return E;
    },
    // المخالفة العشوائية «طفاية محجوبة» لا تظهر ما دامت المنصة هناك
    blocking: () => !!E.obs,
    // للاختبار اليدوي: ExtClear._job('deliver' | 'collect' | 'help' | 'lesson')
    _job(k) {
      ({ deliver: deliverJob, collect: collectJob, help: helpJob, lesson: lessonJob })[k]();
    },
    // للاختبار: تقديم الزمن (ثوانٍ) بخطوات صغيرة
    _tick(sec) {
      for (let t = 0; t < sec; t += 0.05) update(0.05);
    },
  };

  const boot = () => {
    if (typeof S === "undefined" || typeof STATIC_OBSTACLES === "undefined") return setTimeout(boot, 300);
    placeLessonPallet();
    requestAnimationFrame(loop);
    setTimeout(() => {
      const mobile = matchMedia("(pointer: coarse)").matches;
      load([mobile ? "game/models/cargo-worker-mobile.glb" : "game/models/cargo-worker.glb", "game/models/mixamo-worker.glb"]);
    }, 15000);
  };
  boot();
})();
