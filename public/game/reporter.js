/* ===== «الفتّان»: موظف قصير يصوّر كل شيء ويرسل للإدارة على واتساب =====
   شخصية ثانوية (طلب المستخدم 30/11): بدلة بيج وياقة حمراء، كاميرا في يده دائماً.
   يدخل المستودع مرة كل دقيقتين تقريباً، يبحث عن «خبر» (مخالفة سلامة، حريق صغير، حزام متوقف،
   أو اللاعب واقفاً بلا عمل، وإلا يصوّر اللاعب نفسه)، يقترب ويصوّر بوميض، ثم يكتب رسالة واتساب
   للإدارة تظهر في سجل الرسائل، ويغادر وهاتفه على أذنه.
   لا يعطي نقاطاً ولا يخصمها (لم يُتفق على عقوبة بعد): دوره ضغط نفسي وطرافة فقط.

   منفصل عن منطق اللعبة: game.js يستدعي Reporter.update(dt, ctx) كل إطار و reset() مع كل وردية.
   الملف game/models/reporter.glb (Meshy، هيكل Mixamo):
   Walking · Running · Idle_3 · Phone_Conversation · Texting_Walk · Walking_with_Phone */
(function () {
  "use strict";

  const H = 2.55; // أقصر من بقية الموظفين (3.15)
  const FIRST_VISIT = 45; // ثانية بعد بداية الوردية
  const VISIT_EVERY = 115;
  const FILM_R = 3.3; // يقف على هذه المسافة من «الخبر» ليصوّره
  const FILM_T = 2.6; // مدة التصوير (3 ومضات)
  const TEXT_T = 2.8; // مدة كتابة رسالة الواتساب
  const YIELD_R = 2.2; // يفسح الطريق للاعب
  const GIVE_UP = 28; // إن لم يصل خلال هذه المدة يرسل ما رآه من بعيد
  const OUTSIDE_X = 38;
  const DOOR_IN = 30;
  const NATURAL = { Walking: 1.21, Walking_with_Phone: 1.05, Running: 3.2 };
  const FADE = 0.3;
  const T = (a, e) => (window.I18N ? I18N.T(a, e) : a);

  const R = {
    ready: false,
    root: null,
    model: null,
    mixer: null,
    actions: {},
    cur: null,
    scale: 1,
    shown: false,
    state: "off", // off · enter · approach · film · text · leave
    x: 0,
    z: 0,
    yaw: 0,
    to: null,
    route: [],
    stateT: 0,
    clock: 0,
    next: FIRST_VISIT,
    story: null,
    camera: null,
    flash: null,
    feet: [],
    feetRest: [],
    lift: 0,
    idleT: 0,
    lastPx: null,
    bubble: null,
  };
  const V = new THREE.Vector3();

  /* كاميرا صغيرة سوداء بعدسة وفلاش — بوحدات المجسّم (متر)، تُثبَّت في اليد اليمنى */
  function makeCamera() {
    const g = new THREE.Group();
    const M = (c, r, m, e) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m || 0, emissive: e || 0 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.085, 0.06), M(0x1b1d22, 0.45, 0.2));
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.085, 0.07), M(0x101114, 0.7));
    grip.position.set(0.055, 0, 0.005);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.034, 0.05, 20), M(0x2a2d33, 0.3, 0.6));
    lens.rotation.x = Math.PI / 2;
    lens.position.set(-0.01, 0, 0.05);
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.022, 20), M(0x3a5f8f, 0.05, 0.9, 0x0a1a30));
    glass.position.set(-0.01, 0, 0.0755);
    const fl = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.014, 0.004), M(0xe8eef5, 0.2, 0, 0x222222));
    fl.position.set(-0.04, 0.03, 0.031);
    g.add(body, grip, lens, glass, fl);
    g.traverse((o) => {
      if (o.isMesh) o.castShadow = true;
    });
    g.userData.flashMat = fl.material;
    return g;
  }
  // موضع الكاميرا في الكف (قابل للضبط من الكونسول: Reporter.grip ثم Reporter._regrip())
  const GRIP = { pos: [-0.02, 0.09, 0.05], rot: [0, -Math.PI / 2, 0] };

  function load(url) {
    return new Promise((resolve, reject) => {
      if (!THREE.GLTFLoader) return reject(new Error("GLTFLoader missing"));
      new THREE.GLTFLoader().load(
        url,
        (gltf) => {
          const model = gltf.scene;
          let hand = null;
          model.traverse((o) => {
            if (o.isMesh || o.isSkinnedMesh) {
              o.castShadow = true;
              o.receiveShadow = true;
              o.frustumCulled = false;
              [].concat(o.material).forEach((m) => {
                if ("metalness" in m) m.metalness = 0;
                if (m.map) {
                  m.map.anisotropy = 4;
                  if (LOOK.mats.indexOf(m) < 0) LOOK.mats.push(m);
                }
              });
            }
            if (o.isBone && /RightHand$/.test(o.name)) hand = o;
          });
          applyLook();
          model.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(model);
          R.scale = H / Math.max(0.1, box.max.y - box.min.y);
          model.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
          const root = new THREE.Group();
          root.scale.setScalar(R.scale);
          root.add(model);
          root.visible = false;
          if (hand) {
            const cam = makeCamera();
            hand.updateMatrixWorld(true);
            const ws = new THREE.Vector3();
            hand.getWorldScale(ws);
            const k = 1 / Math.max(1e-6, ws.x / R.scale || 1);
            R.k = Math.abs(k) > 0 && isFinite(k) ? k : 1;
            cam.scale.setScalar(R.k);
            hand.add(cam);
            R.camera = cam;
            regrip();
          }
          // ومضة الفلاش: ضوء نقطي قوي وقصير أمام الكاميرا
          R.flash = new THREE.PointLight(0xffffff, 0, 7, 2);
          root.add(R.flash);
          R.flash.position.set(0, 1.25 / R.scale, 0.5 / R.scale);
          const mixer = new THREE.AnimationMixer(model);
          (gltf.animations || []).forEach((clip) => {
            // في مكانه: المحاكاة تحرّك الجسم، نلغي أي انزياح أفقي للحوض
            clip.tracks.forEach((t) => {
              if (/Hips\.position$/.test(t.name)) {
                const v = t.values,
                  x0 = v[0],
                  z0 = v[2];
                for (let i = 0; i < v.length; i += 3) {
                  v[i] = x0;
                  v[i + 2] = z0;
                }
              }
            });
            const a = mixer.clipAction(clip);
            a.enabled = true;
            a.setEffectiveWeight(0);
            a.play();
            R.actions[clip.name] = a;
          });
          if (!R.actions.Idle_3 || !R.actions.Walking) return reject(new Error(url + ": clips missing"));
          // «يصوّر / يكتب»: الجزء العلوي من Texting_Walk (الجهاز أمامه بيديه) فوق وقفة ثابتة من Idle_3
          const tw = R.actions.Texting_Walk && R.actions.Texting_Walk.getClip();
          if (tw) {
            const UP = /(Spine|Neck|Head|Shoulder|Arm|Hand)/;
            const idle = R.actions.Idle_3.getClip();
            const tracks = tw.tracks.filter((t) => UP.test(t.name)).map((t) => t.clone());
            idle.tracks.forEach((t) => {
              if (UP.test(t.name)) return;
              const n = t.getValueSize();
              tracks.push(new t.constructor(t.name, [0], Array.from(t.values.slice(0, n))));
            });
            const a = mixer.clipAction(new THREE.AnimationClip("Filming", tw.duration, tracks));
            a.enabled = true;
            a.setEffectiveWeight(0);
            a.setEffectiveTimeScale(0.6);
            a.play();
            R.actions.Filming = a;
          }
          R.mixer = mixer;
          R.model = model;
          R.root = root;
          play("Idle_3", 0);
          model.traverse((o) => {
            if (o.isBone && /(LeftFoot|RightFoot|LeftToeBase|RightToeBase)$/.test(o.name)) R.feet.push(o);
          });
          mixer.update(0);
          root.updateMatrixWorld(true);
          R.feetRest = R.feet.map((b) => b.getWorldPosition(V).y);
          R.ready = true;
          resolve(root);
        },
        undefined,
        reject,
      );
    });
  }
  function regrip() {
    if (!R.camera) return;
    const k = R.k || 1;
    R.camera.position.set(GRIP.pos[0] * k, GRIP.pos[1] * k, GRIP.pos[2] * k);
    R.camera.rotation.set(GRIP.rot[0], GRIP.rot[1], GRIP.rot[2]);
  }

  function play(name, fade) {
    const next = R.actions[name] ? name : "Idle_3";
    if (next === R.cur) return;
    const to = R.actions[next],
      from = R.cur && R.actions[R.cur];
    to.reset();
    to.setEffectiveWeight(1);
    if (from && fade) to.crossFadeFrom(from, fade, true);
    else if (from) from.setEffectiveWeight(0);
    R.cur = next;
  }
  function show(on) {
    if (!R.root) return;
    R.shown = on;
    R.root.visible = on;
    if (!on) bubble(false);
  }
  function turnTo(yaw, dt, rate) {
    const dy = Math.atan2(Math.sin(yaw - R.yaw), Math.cos(yaw - R.yaw));
    R.yaw += dy * Math.min(1, dt * rate);
  }
  function footLift() {
    let m = 1e9;
    for (let i = 0; i < R.feet.length; i++) m = Math.min(m, R.feet[i].getWorldPosition(V).y - R.root.position.y - R.feetRest[i]);
    return m === 1e9 ? 0 : m;
  }

  /* ---------- «الخبر»: ماذا سيصوّر؟ (أولوية: حريق ← مخالفة ← حزام متوقف ← لاعب بلا عمل ← اللاعب نفسه) ---------- */
  function findStory(ctx) {
    const sf = window.SmallFire;
    if (sf && sf.active && sf.rules) return { k: "fire", x: sf.rules.POS.x, z: sf.rules.POS.z };
    const hz = window.Hazards && Hazards.active;
    if (hz && hz.g) {
      const kd = Hazards.kinds && Hazards.kinds[hz.kind];
      return { k: "hazard", x: hz.g.position.x, z: hz.g.position.z, ref: hz, label: kd && kd.short ? T(kd.short[0], kd.short[1]) : T("مخالفة", "a violation") };
    }
    if (ctx.jam) return { k: "jam", x: ctx.px.x, z: ctx.px.z, follow: true };
    if (R.idleT > 6) return { k: "idle", x: ctx.px.x, z: ctx.px.z, follow: true };
    return { k: "player", x: ctx.px.x, z: ctx.px.z, follow: true, carrying: !!ctx.held };
  }
  // نص رسالة الواتساب للإدارة حسب الخبر
  const LINES = {
    fire: [["🔥 حريق في المستودع!! صوّرته قبل أن يطفئه أحد", "🔥 Fire in the warehouse!! Got a photo before anyone put it out"]],
    hazard: [
      ["📸 {x} في المستودع ولا أحد انتبه! الصورة مرفقة", "📸 {x} in the warehouse and nobody noticed! Photo attached"],
      ["📸 شوفوا هذا: {x}… أرسل لكم الدليل", "📸 Look at this: {x}… sending you the proof"],
    ],
    jam: [["📸 الحزام واقف والطرود متكدسة… الموظف يتفرج", "📸 The belt has stopped and parcels are piling up… the clerk is just watching"]],
    idle: [
      ["📸 الموظف واقف بلا شغل من دقيقة، الصورة مرفقة 👀", "📸 The clerk has been standing idle for a minute, photo attached 👀"],
      ["📸 استراحة غير رسمية في منطقة الفرز…", "📸 An unofficial break in the sorting area…"],
    ],
    player: [
      ["📸 صوّرت الموظف وهو يفرز… أنتظر الغلطة الجاية 👀", "📸 Filmed the clerk sorting… waiting for the next mistake 👀"],
      ["📸 كل شيء يبدو تمام… للأسف ما عندي أخبار اليوم 😒", "📸 Everything looks fine… sadly no news today 😒"],
      ["📸 الموظف يحمل طرداً ويمشي بسرعة. مراقَب ✔", "📸 The clerk is carrying a parcel at speed. Under watch ✔"],
    ],
    beaten: [["😒 وصلت متأخراً… المخالفة اختفت قبل أن أصوّرها. المرة الجاية!", "😒 Too late… the violation was gone before I could film it. Next time!"]],
  };
  function line(k) {
    const list = LINES[k] || LINES.player;
    const pick = list[Math.floor(Math.random() * list.length)];
    return T(pick[0], pick[1]);
  }
  function sendWhatsApp(story) {
    let txt = line(story.k).replace("{x}", story.label || "");
    if (story.k === "player" && story.carrying === false && /يحمل|carrying/.test(txt)) txt = line("player");
    const html = '<b class="t">💬 ' + T("واتساب ← الإدارة", "WhatsApp → Management") + "</b><small>" + txt.replace(/[<>&]/g, "") + "</small>";
    if (window.MsgFeed) MsgFeed.push(html, "#25D366", 6500, { rich: true });
    else if (typeof toast === "function") toast(txt, "#25D366", 5000);
    if (typeof snd === "function") snd("cardflip", 1.4); // «وُش» إرسال رسالة
  }

  /* فقاعة «يكتب…» فوق رأسه أثناء كتابة الرسالة */
  function bubble(on) {
    if (!R.bubble && on) {
      R.bubble = document.createElement("div");
      R.bubble.className = "rp-bubble";
      R.bubble.setAttribute("aria-hidden", "true");
      R.bubble.innerHTML = '<span class="rp-wa">💬</span><i></i><i></i><i></i>';
      (document.getElementById("stage") || document.body).appendChild(R.bubble); // داخل المسرح (isolation) كي تبقى أسفل رسائل اليمين
    }
    if (R.bubble) R.bubble.classList.toggle("on", !!on);
  }
  function placeBubble(cam) {
    if (!R.bubble || !R.bubble.classList.contains("on") || !cam) return;
    V.set(R.x, H + 0.55, R.z).project(cam);
    const behind = V.z > 1;
    R.bubble.style.opacity = behind ? "0" : "";
    R.bubble.style.transform = "translate(" + Math.round((V.x * 0.5 + 0.5) * innerWidth) + "px," + Math.round((-V.y * 0.5 + 0.5) * innerHeight) + "px)";
  }
  function shutter() {
    if (typeof actx === "undefined" || !actx || typeof sfxOut !== "function" || document.hidden) return;
    try {
      // نقرة غالق قصيرة: ضجيج مرشَّح بغلاف سريع
      const len = Math.floor(actx.sampleRate * 0.06);
      const buf = actx.createBuffer(1, len, actx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
      const s = actx.createBufferSource(),
        f = actx.createBiquadFilter(),
        g = actx.createGain();
      s.buffer = buf;
      f.type = "highpass";
      f.frequency.value = 1800;
      g.gain.value = 0.12;
      s.connect(f);
      f.connect(g);
      g.connect(sfxOut());
      s.start();
      s.onended = () => {
        s.disconnect();
        f.disconnect();
        g.disconnect();
      };
    } catch (e) {
      /* الصوت اختياري */
    }
  }

  /* ---------- الزيارة ---------- */
  const doorZ = (ctx) => Math.min(ctx.safe.maxZ, ctx.door || 6);
  function startVisit(ctx) {
    R.story = findStory(ctx);
    let side = R.story.x < 0 ? -1 : 1; // يدخل من الباب الأقرب إلى الخبر
    // الموظف المتجول عند هذا الباب الآن؟ يدخل من الباب الآخر حتى لا يتداخلا
    const c = window.AmbientStaff && AmbientStaff.state;
    if (c && c.shown && c.x * side > DOOR_IN - 8) side = -side;
    const dz = doorZ(ctx);
    R.x = side * OUTSIDE_X;
    R.z = dz;
    R.yaw = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    R.route = [{ x: side * DOOR_IN, z: dz, via: true }];
    R.to = R.route.shift();
    R.state = "enter";
    R.stateT = 0;
    show(true);
  }
  function filmSpot(story, ctx) {
    // يقف على بعد FILM_R من الخبر، من جهته، داخل ممر المشاة الآمن
    const dx = R.x - story.x,
      dz = R.z - story.z,
      d = Math.hypot(dx, dz) || 1;
    const x = story.x + (dx / d) * FILM_R,
      z = Math.max(ctx.safe.minZ, Math.min(ctx.safe.maxZ, story.z + (dz / d) * FILM_R));
    return { x: Math.max(-DOOR_IN, Math.min(DOOR_IN, x)), z };
  }
  function leave(ctx, run) {
    const side = R.x < 0 ? -1 : 1;
    const dz = doorZ(ctx);
    R.state = "leave";
    R.run = !!run;
    R.to = Math.abs(R.x) < DOOR_IN ? { x: side * DOOR_IN, z: dz, via: true } : { x: side * OUTSIDE_X, z: dz, exit: true };
    R.route = [{ x: side * OUTSIDE_X, z: dz, exit: true }];
    bubble(false);
  }

  /* من يقف في طريقه؟ يفسح للاعب والمفتش والموظف المتجول والرافعة، ولا يدخل في أحد */
  function blocker(ctx, follow) {
    const d = (x, z) => Math.hypot(x - R.x, z - R.z);
    const ahead = (x, z) => {
      // أمامه فقط (لا يتوقف لمن يمر خلفه)
      const fx = Math.sin(R.yaw),
        fz = Math.cos(R.yaw);
      return (x - R.x) * fx + (z - R.z) * fz > -0.2;
    };
    if ((R.passT || 0) > 0) return ctx.driving && ctx.fk && d(ctx.fk.position.x, ctx.fk.position.z) < 3 && ahead(ctx.fk.position.x, ctx.fk.position.z) ? ctx.fk.position : null;
    if (!follow && ctx.px && d(ctx.px.x, ctx.px.z) < YIELD_R && ahead(ctx.px.x, ctx.px.z)) return ctx.px;
    const I = ctx.inspector;
    if (I && I.active && I.g && I.g.visible && d(I.x, I.z) < 2.8 && ahead(I.x, I.z)) return { x: I.x, z: I.z };
    // موظف أمام موظف: بعد 4 ث من الانتظار المتبادل يكمل كلٌّ طريقه (لا يتجمدان وجهاً لوجه)
    if ((R.blockedT || 0) > 4) return ctx.driving && ctx.fk && d(ctx.fk.position.x, ctx.fk.position.z) < 5 && ahead(ctx.fk.position.x, ctx.fk.position.z) ? ctx.fk.position : null;
    const c = window.AmbientStaff && AmbientStaff.state;
    if (c && c.shown && d(c.x, c.z) < 2.2 && ahead(c.x, c.z)) return { x: c.x, z: c.z };
    for (const w of [window.ExtClear && ExtClear.state, window.ExtClear2 && ExtClear2.state]) if (w && w.shown && d(w.x, w.z) < 2.4 && ahead(w.x, w.z)) return { x: w.x, z: w.z };
    if (window.Janitor) for (const j of Janitor.solids()) if (d(j.x, j.z) < j.r + 1.1 && ahead(j.x, j.z)) return j;
    // طرد على الأرض أمامه: يتنحّى عنه بدل أن يمر فوقه
    if (typeof floorItemNear === "function") {
      const p = floorItemNear(R.x + Math.sin(R.yaw) * 0.8, R.z + Math.cos(R.yaw) * 0.8, 0.8);
      if (p) return p;
    }
    if (ctx.driving && ctx.fk && d(ctx.fk.position.x, ctx.fk.position.z) < 5 && ahead(ctx.fk.position.x, ctx.fk.position.z)) return ctx.fk.position;
    return null;
  }
  // يقف لمن أمامه، وإن طال الانتظار يتنحّى جانباً داخل الممر ويكمل
  function yieldTo(b, dt, ctx) {
    R.blockedT = (R.blockedT || 0) + dt;
    if (R.blockedT > 2.2) {
      R.passT = 2.5; // طال الانتظار: يكمل طريقه ولا يتجمد أمام أحد (يتجاوز العائق)
      R.blockedT = 0;
    }
    turnTo(Math.atan2(b.x - R.x, b.z - R.z), dt, 3);
    if (R.blockedT > 1.2) {
      // يتنحّى عمودياً على اتجاه سيره، بعيداً عن جهة العائق، فيدور حوله بدل الوقوف أمامه
      const tx = (R.to ? R.to.x : b.x) - R.x,
        tz = (R.to ? R.to.z : b.z) - R.z,
        tl = Math.hypot(tx, tz) || 1;
      const qx = -tz / tl,
        qz = tx / tl;
      const sgn = (b.x - R.x) * qx + (b.z - R.z) * qz > 0 ? -1 : 1;
      const sp = 1.1 * dt;
      R.x += qx * sgn * sp;
      const nz = Math.max(ctx.safe.minZ, Math.min(ctx.safe.maxZ, R.z + qz * sgn * sp));
      R.z = nz;
      turnTo(Math.atan2(qx * sgn, qz * sgn), dt, 5);
      play("Walking", FADE);
    } else play("Idle_3", FADE);
  }

  function walkTo(dt, gait, mult) {
    const dx = R.to.x - R.x,
      dz = R.to.z - R.z,
      dist = Math.hypot(dx, dz);
    if (dist < 0.15) return true;
    const sp = (NATURAL[gait] || 1.2) * R.scale * (mult || 1);
    const step = Math.min(dist, sp * dt);
    R.x += (dx / dist) * step;
    R.z += (dz / dist) * step;
    turnTo(Math.atan2(dx, dz), dt, 6);
    play(gait, FADE);
    R.actions[gait] && R.actions[gait].setEffectiveTimeScale(mult || 1);
    return false;
  }

  /* ---------- لون البدلة ولون البشرة (من صفحة الإدارة) ----------
     نسيج Meshy صورة واحدة مقطّعة، فلا توجد مادة منفصلة للبدلة أو للجلد. نصنّف كل بكسل بقربه من ألوان
     الشخصية الأصلية (مركز كل لون من تجميع k-means للنسيج) بوزن ناعم، ثم نستبدل لون البدلة/الجلد ونُبقي
     الإضاءة والظلال المرسومة (نسبة السطوع للمركز). جدول 32³ مسبق يجعل التلوين سريعاً حتى لنسيج 2048. */
  const PAL = [
    [182, 155, 129], // 0 البدلة البيج
    [129, 116, 105], // 1 البنطال الرمادي
    [217, 141, 111], // 2 الجلد
    [24, 17, 14], // 3 الشعر
    [250, 247, 243], // 4 القميص الأبيض
    [84, 66, 56], // 5 الحذاء
    [171, 27, 44], // 6 الياقة الحمراء
    [232, 172, 184], // 7 ربطة العنق الوردية
  ];
  const LOOK = { shirt: "", skin: "", mats: [], lut: null, done: "" };
  const hex = (h) => (/^#[0-9a-f]{6}$/i.test(h || "") ? [1, 3, 5].map((i) => parseInt(h.substr(i, 2), 16)) : null);
  const lumOf = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  function buildLut() {
    const lut = new Float32Array(32768 * 2),
      s2 = 2 * 26 * 26;
    for (let i = 0; i < 32768; i++) {
      const r = ((i >> 10) << 3) + 4,
        g = (((i >> 5) & 31) << 3) + 4,
        b = ((i & 31) << 3) + 4;
      let sum = 0,
        w0 = 0,
        w2 = 0;
      for (let k = 0; k < PAL.length; k++) {
        const c = PAL[k],
          d = (r - c[0]) * (r - c[0]) + (g - c[1]) * (g - c[1]) + (b - c[2]) * (b - c[2]);
        const w = Math.exp(-d / s2);
        sum += w;
        if (k === 0) w0 = w;
        else if (k === 2) w2 = w;
      }
      // الوزن يضعف بعيداً عن كل الألوان (مثل الخلفية السوداء بين القطع)
      const far = Math.min(1, sum * 4);
      // انتقال حاد قليلاً: البكسل الأقرب بوضوح للبدلة يأخذ اللون كاملاً، والحواف تمتزج
      const sharp = (w) => Math.max(0, Math.min(1, (w - 0.2) / 0.4));
      lut[i * 2] = sum > 0 ? sharp(w0 / sum) * far : 0;
      lut[i * 2 + 1] = sum > 0 ? sharp(w2 / sum) * far : 0;
    }
    return lut;
  }
  function recolorImage(img, shirt, skin) {
    const w = img.width,
      h = img.height;
    const cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;
    const cx = cv.getContext("2d");
    cx.drawImage(img, 0, 0);
    if (!shirt && !skin) return cv;
    const lut = LOOK.lut || (LOOK.lut = buildLut());
    const id = cx.getImageData(0, 0, w, h),
      d = id.data;
    const L0 = lumOf(PAL[0]),
      L2 = lumOf(PAL[2]);
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i],
        g = d[i + 1],
        b = d[i + 2];
      const q = (((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3)) * 2;
      const ws = shirt ? lut[q] : 0,
        wk = skin ? lut[q + 1] : 0;
      if (ws < 0.02 && wk < 0.02) continue;
      const L = lumOf([r, g, b]);
      let nr = r,
        ng = g,
        nb = b;
      if (ws >= 0.02) {
        const k = L / L0;
        nr += (shirt[0] * k - r) * ws;
        ng += (shirt[1] * k - g) * ws;
        nb += (shirt[2] * k - b) * ws;
      }
      if (wk >= 0.02) {
        const k = L / L2;
        nr += (skin[0] * k - r) * wk;
        ng += (skin[1] * k - g) * wk;
        nb += (skin[2] * k - b) * wk;
      }
      d[i] = nr < 0 ? 0 : nr > 255 ? 255 : nr;
      d[i + 1] = ng < 0 ? 0 : ng > 255 ? 255 : ng;
      d[i + 2] = nb < 0 ? 0 : nb > 255 ? 255 : nb;
    }
    cx.putImageData(id, 0, 0);
    return cv;
  }
  function applyLook() {
    const key = LOOK.shirt + "|" + LOOK.skin;
    if (!LOOK.mats.length || key === LOOK.done) return;
    const shirt = hex(LOOK.shirt),
      skin = hex(LOOK.skin);
    try {
      LOOK.mats.forEach((m) => {
        const t = m.map;
        if (!t) return;
        if (!t.__lookSrc) t.__lookSrc = t.image; // الصورة الأصلية من Meshy (Texture في r128 بلا userData)
        const src = t.__lookSrc;
        if (!src || !src.width) return;
        t.image = shirt || skin ? recolorImage(src, shirt, skin) : src;
        t.needsUpdate = true;
      });
      LOOK.done = key;
    } catch (e) {
      console.warn("[reporter] look:", e);
    }
  }
  function setLook(c) {
    LOOK.shirt = (c && hex(c.shirt) && c.shirt) || "";
    LOOK.skin = (c && hex(c.skin) && c.skin) || "";
    applyLook();
  }

  // مفتاح صفحة الإدارة «إظهار الفتّان»: إن أُخفي لا يدخل المستودع إطلاقاً
  let enabled = true;
  function setEnabled(v) {
    enabled = !!v;
    if (!enabled) {
      R.state = "off";
      if (R.ready && R.shown) show(false);
    }
  }
  function update(dt, ctx) {
    if (!R.ready || !ctx) return;
    R.ctx = ctx;
    /* نشرة السلامة مفتوحة واللعبة متوقفة: لا يبقى الموظف متجمداً في منتصف خطوة.
       يقف منتبهاً (وقفة هادئة) ويلتفت نحو اللاعب، وحركته وحدها تمضي بزمن صغير ثابت. */
    /* ممر عبور إجباري (game.js: crewUnstick) */
    if (R.ghosting) {
      if (!R.shown) return;
      const g = R.to;
      if (g) turnTo(Math.atan2(g.x - R.x, g.z - R.z), dt, 5);
      play("Walking", FADE);
      R.blockedT = 0;
      if (R.mixer) R.mixer.update(dt);
      R.root.position.set(R.x, 0, R.z);
      R.root.rotation.y = R.yaw;
      return;
    }
    if (ctx.brief) {
      if (!R.shown) return;
      const adt = ctx.animDt || 0.016;
      play("Idle_3", 0.25);
      if (ctx.px) turnTo(Math.atan2(ctx.px.x - R.x, ctx.px.z - R.z), adt, 2.2);
      if (R.mixer) R.mixer.update(adt);
      R.root.position.set(R.x, 0, R.z);
      R.root.rotation.y = R.yaw;
      return;
    }

    if (!enabled) {
      if (R.shown) show(false);
      R.state = "off";
      return;
    }
    if (!ctx.run || ctx.lowPerf) {
      if (R.shown) show(false);
      if (!ctx.run) R.state = "off";
      return;
    }
    placeBubble(ctx.camera);
    if (dt <= 0) return;
    R.clock += dt;
    // هل اللاعب واقف بلا حركة؟ (خبر محتمل)
    if (ctx.px) {
      if (R.lastPx && Math.hypot(ctx.px.x - R.lastPx.x, ctx.px.z - R.lastPx.z) < 0.02 && !ctx.held) R.idleT += dt;
      else R.idleT = 0;
      R.lastPx = { x: ctx.px.x, z: ctx.px.z };
    }

    if (R.state === "off") {
      // يأتي في موعده، أو أبكر إن «شمّ» خبراً ساخناً (مخالفة أو حريق صغير) بعد أول زيارة
      const scoop = R.clock > FIRST_VISIT && ((window.Hazards && Hazards.active) || (window.SmallFire && SmallFire.active)) && R.clock >= R.next - 70;
      if ((R.clock < R.next && !scoop) || ctx.fireActive || ctx.busy) return;
      R.next = R.clock + VISIT_EVERY;
      startVisit(ctx);
    }
    // إنذار الحريق الكبير: يخرج راكضاً
    if (ctx.fireActive && R.state !== "leave") leave(ctx, true);

    R.stateT += dt;
    const st = R.story;
    // خبر ساخن (حريق أو مخالفة): يسرع ليلحق به قبل أن يختفي
    const hot = st && (st.k === "fire" || st.k === "hazard");
    const hurry = hot ? (R.actions.Running ? ["Running", 0.62] : ["Walking", 1.6]) : ["Walking", 1];
    if (R.passT > 0) R.passT -= dt;
    const blk = R.state === "film" || R.state === "text" || (R.state === "leave" && R.run) ? null : blocker(ctx, st && st.follow && R.state === "approach");
    if (blk && (R.state === "enter" || R.state === "approach" || R.state === "leave")) {
      yieldTo(blk, dt, ctx);
    } else if (R.state === "enter") {
      R.blockedT = 0;
      if (walkTo(dt, hurry[0], hurry[1])) {
        R.state = "approach";
        R.stateT = 0;
        R.to = filmSpot(st, ctx);
      }
    } else if (R.state === "approach") {
      // المخالفة اختفت (أبلغ عنها اللاعب): يتذمر ويغادر
      if (st.k === "hazard" && window.Hazards && Hazards.active !== st.ref) {
        R.story = { k: "beaten" };
        R.state = "text";
        R.stateT = 0;
        play(R.actions.Filming ? "Filming" : "Idle_3", 0.4);
        bubble(true);
      } else {
        if (st.follow && ctx.px) {
          st.x = ctx.px.x;
          st.z = ctx.px.z;
          R.to = filmSpot(st, ctx);
        }
        R.blockedT = 0;
        if (walkTo(dt, hurry[0], hurry[1]) || Math.hypot(st.x - R.x, st.z - R.z) <= FILM_R + 0.2 || R.stateT > GIVE_UP) {
          R.state = "film";
          R.stateT = 0;
          R.shots = 0;
          play(R.actions.Filming ? "Filming" : "Idle_3", 0.4);
        }
      }
    } else if (R.state === "film") {
      turnTo(Math.atan2(st.x - R.x, st.z - R.z), dt, 5);
      // ثلاث ومضات متتالية
      const due = Math.floor((R.stateT / FILM_T) * 3.2);
      if (due > R.shots && R.shots < 3) {
        R.shots++;
        R.flashT = 0.12;
        shutter();
      }
      if (R.stateT >= FILM_T) {
        R.state = "text";
        R.stateT = 0;
        bubble(true);
      }
    } else if (R.state === "text") {
      turnTo(Math.atan2((ctx.camPos ? ctx.camPos.x : R.x) - R.x, (ctx.camPos ? ctx.camPos.z : R.z + 5) - R.z), dt, 2);
      if (R.stateT >= TEXT_T) {
        sendWhatsApp(R.story);
        leave(ctx, false);
      }
    } else if (R.state === "leave") {
      const gait = R.run ? (R.actions.Running ? "Running" : "Walking") : R.actions.Walking_with_Phone ? "Walking_with_Phone" : "Walking";
      if (walkTo(dt, gait, R.run && !R.actions.Running ? 1.8 : 1)) {
        if (R.to.via) R.to = R.route.shift();
        else {
          R.state = "off";
          show(false);
          return;
        }
      }
    }

    // ومضة الفلاش
    if (R.flash) {
      R.flashT = Math.max(0, (R.flashT || 0) - dt);
      R.flash.intensity = R.flashT > 0 ? 6 : 0;
      if (R.camera && R.camera.userData.flashMat) R.camera.userData.flashMat.emissive.setHex(R.flashT > 0 ? 0xffffff : 0x222222);
    }
    R.mixer.update(dt);
    R.root.position.set(R.x, 0, R.z);
    R.root.rotation.y = R.yaw;
    R.root.updateMatrixWorld(true);
    const lift = Math.max(0, footLift());
    R.lift += (lift - R.lift) * Math.min(1, dt * 12);
    R.root.position.y = -R.lift;
  }

  function reset() {
    R.state = "off";
    R.clock = 0;
    R.next = FIRST_VISIT;
    R.story = null;
    R.idleT = 0;
    R.lastPx = null;
    show(false);
  }

  window.Reporter = {

    /* مخرج أخير حين يتكرر التعليق: يغادر فوراً ويعود في زيارته التالية */
    bail() {
      try { leave(R.ctx || {}, true); } catch (e) { R.state = "leave"; }
      R.blockedT = 0;
    },    load,
    update,
    reset,
    setEnabled,
    setLook,
    _recolor: recolorImage,
    get enabled() {
      return enabled;
    },
    state: R,
    grip: GRIP,
    lines: LINES,
    _regrip: regrip,
    // للاختبار اليدوي: Reporter._visit()
    _visit() {
      R.next = R.clock;
      R.state = "off";
    },
  };
})();
