/* ===== موظف متجول (دور ثانوي) =====
   موظف يحمل دفتراً يعبر المستودع مرتين كل 3 دقائق. لا يقف إلا أمام مناطق فيها طرود مرتّبة في أماكنها،
   وليس عندها كلها: يختار منطقة أو اثنتين في كل عبور ويسجّل ملاحظة في دفتره ثم يكمل ويخرج من الطرف الآخر.
   لا يعطي نقاطاً ولا يخصمها ولا يتكلم: دوره أن يجعل المستودع حيّاً فقط.

   منفصل عن منطق اللعبة: game.js يستدعي AmbientStaff.update(dt, ctx) مرة كل إطار و reset() مع كل وردية.
   - العبور الأول بعد FIRST_PASS ثانية من بدء الوردية، ثم عبور كل PASS_EVERY ثانية.
   - يمشي في ممر المشاة الآمن نفسه الذي يستعمله المفتش، فلا يدخل مناطق الفرز ولا الحزام.
   - يتوقف ويفسح الطريق للاعب وللرافعة الشوكية وللمفتش.
   - عند إنذار الحريق يخرج من المستودع، ويعود بعد انتهائه.
   - dt = 0 حين تتجمد اللعبة (أسئلة، ألغاز)، فيتجمد معها.
   - يرفع إبهامه (Agree_Gesture) بعد ملاحظته إن كانت المنطقة مرتّبة جيداً (TIDY طرود فأكثر).
   الملف game/models/clerk.glb (Meshy، هيكل Mixamo): Walking · Texting_Walk · Idle_3 · Listening_Gesture · Hand_on_Hip_Gesture · Agree_Gesture */
(function () {
  "use strict";

  const H = 3.15; // قامة الموظف في اللعبة (مثل المفتش تقريباً)
  const FIRST_PASS = 20; // ثانية بعد بداية الوردية
  const PASS_EVERY = 90; // عبوران كل 3 دقائق
  const MAX_STOPS = 2; // لا يقف عند كل المناطق
  const TIDY = 3; // عدد الطرود الذي يجعله يرفع إبهامه للمنطقة
  const REACT_T = 1.8; // مدة التوقف وهز الرأس عند مخالفة سلامة
  const FADE = 0.3;
  // السرعة الطبيعية لكل مشية بأمتار المجسّم (مقيسة من حركة القدم أثناء ملامسة الأرض)
  const NATURAL = { Walking: 1.21, Texting_Walk: 1.04 };
  const YIELD = { player: 2.4, forklift: 5.5, inspector: 3.2 };
  const EDGE_X = 33;
  const OUTSIDE_X = 38; // خارج المبنى خلف باب الدخول
  const DOOR_IN = 30; // داخل الباب مباشرة قبل أن ينعطف
  const doorZ = (ctx) => Math.min(ctx.safe.maxZ, ctx.door || 6);

  const S = {
    root: null,
    model: null,
    mixer: null,
    actions: {},
    cur: null,
    scale: 1,
    ready: false,
    shown: false,
    state: "off", // off · enter · walk · pause · leave · gone
    x: 0,
    z: 0,
    yaw: 0,
    to: null,
    gait: "Texting_Walk",
    pauseT: 0,
    pauseClip: "Listening_Gesture",
    blockedT: 0,
    route: [],
    thumbed: false,
    faceTo: null,
    clock: 0,
    nextPass: FIRST_PASS,
    feet: [],
    feetRest: [],
    lift: 0,
  };
  const V = new THREE.Vector3();

  // كم ترتفع أخفض قدم عن وضع الوقوف (بوحدات المشهد)؛ المشيات المسجّلة ترفع الجسم قليلاً
  function footLift() {
    let m = 1e9;
    for (let i = 0; i < S.feet.length; i++) m = Math.min(m, S.feet[i].getWorldPosition(V).y - S.root.position.y - S.feetRest[i]);
    return m === 1e9 ? 0 : m;
  }

  /* دفتر بسيط: لوح بني، ورقة، ومشبك معدني — بوحدات المجسّم (متر) ويُثبَّت في اليد اليمنى */
  function makeClipboard() {
    const g = new THREE.Group();
    const M = (c, r, m) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m || 0 });
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.31, 0.012), M(0x7a5236, 0.7));
    const paper = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.25, 0.002), M(0xf4f1e8, 0.9));
    paper.position.set(0, -0.02, 0.007);
    const lines = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.004, 0.001), M(0x8090a8, 0.9));
    for (let i = 0; i < 6; i++) {
      const l = lines.clone();
      l.position.set(0, 0.06 - i * 0.03, 0.009);
      g.add(l);
    }
    const clip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.035, 0.02), M(0xb8c2c8, 0.35, 0.8));
    clip.position.set(0, 0.145, 0.01);
    g.add(board, paper, clip);
    g.traverse((o) => {
      if (o.isMesh) o.castShadow = true;
    });
    return g;
  }
  // موضع الدفتر في اليد (قابل للضبط من الكونسول: AmbientStaff.grip)
  const GRIP = { pos: [-0.045, 0.07, -0.085], rot: [0, -Math.PI / 2, 0] };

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
                if (m.map) m.map.anisotropy = 4;
              });
            }
            if (o.isBone && /RightHand$/.test(o.name)) hand = o;
            if (o.isBone && /Head$/.test(o.name)) S.head = o;
          });
          model.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(model);
          const h = Math.max(0.1, box.max.y - box.min.y);
          S.scale = H / h;
          model.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
          const root = new THREE.Group();
          root.scale.setScalar(S.scale);
          root.add(model);
          root.visible = false;
          if (hand) {
            const cb = makeClipboard();
            // العظمة قد تحمل مقياساً خاصاً؛ نعادله لنبقي الدفتر بالأمتار
            hand.updateMatrixWorld(true);
            const ws = new THREE.Vector3();
            hand.getWorldScale(ws);
            const k = 1 / Math.max(1e-6, ws.x / S.scale || 1);
            cb.scale.setScalar(Math.abs(k) > 0 && isFinite(k) ? k : 1);
            cb.position.set(GRIP.pos[0] * k, GRIP.pos[1] * k, GRIP.pos[2] * k);
            cb.rotation.set(GRIP.rot[0], GRIP.rot[1], GRIP.rot[2]);
            hand.add(cb);
            S.clipboard = cb;
            S.hand = hand;
          }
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
            S.actions[clip.name] = a;
          });
          if (!S.actions.Idle_3 || !S.actions.Walking) return reject(new Error(url + ": clips missing"));
          // «يكتب ملاحظة»: الجزء العلوي من Texting_Walk (يداه أمامه على الدفتر) فوق وقفة ثابتة من Idle_3
          const tw = S.actions.Texting_Walk && S.actions.Texting_Walk.getClip();
          if (tw) {
            const UP = /(Spine|Neck|Head|Shoulder|Arm|Hand)/;
            const idle = S.actions.Idle_3.getClip();
            const tracks = tw.tracks.filter((t) => UP.test(t.name)).map((t) => t.clone());
            idle.tracks.forEach((t) => {
              if (UP.test(t.name)) return;
              const n = t.getValueSize();
              tracks.push(new t.constructor(t.name, [0], Array.from(t.values.slice(0, n))));
            });
            const a = mixer.clipAction(new THREE.AnimationClip("Writing", tw.duration, tracks));
            a.enabled = true;
            a.setEffectiveWeight(0);
            a.setEffectiveTimeScale(0.7);
            a.play();
            S.actions.Writing = a;
          }
          S.mixer = mixer;
          S.model = model;
          S.root = root;
          play("Idle_3", 0);
          // تثبيت القدمين: نقيس ارتفاع عظام القدم في الوقوف، ثم نُنزل الجسم كل إطار حتى تلامس أخفض قدم الأرض
          model.traverse((o) => {
            if (o.isBone && /(LeftFoot|RightFoot|LeftToeBase|RightToeBase)$/.test(o.name)) S.feet.push(o);
          });
          mixer.update(0);
          root.updateMatrixWorld(true);
          S.feetRest = S.feet.map((b) => b.getWorldPosition(V).y);
          S.ready = true;
          resolve(root);
        },
        undefined,
        reject,
      );
    });
  }

  function play(name, fade) {
    const next = S.actions[name] ? name : "Idle_3";
    if (next === S.cur) return;
    const to = S.actions[next],
      from = S.cur && S.actions[S.cur];
    to.reset();
    to.setEffectiveWeight(1);
    if (from && fade) to.crossFadeFrom(from, fade, true);
    else if (from) from.setEffectiveWeight(0);
    S.cur = next;
  }

  // مناطق فيها طرود موضوعة في أماكنها (ليست FOD)
  function stocked(ctx) {
    return (ctx.zones || []).filter((z) => z.k !== "fod" && z.items && z.items.some(Boolean));
  }

  // مسار العبور: من طرف إلى الطرف الآخر، مع وقفة أو اثنتين عند مناطق مرتّبة يختارها عشوائياً
  function planPass(ctx) {
    const fromLeft = ctx.px ? ctx.px.x > 0 : Math.random() < 0.5; // يدخل من الجهة البعيدة فيمرّ أمام اللاعب
    const dir = fromLeft ? 1 : -1;
    const pool = stocked(ctx).slice();
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const n = pool.length ? 1 + (Math.random() < 0.5 ? 1 : 0) : 0;
    const stops = pool
      .slice(0, Math.min(MAX_STOPS, n))
      .sort((p, q) => (p.x - q.x) * dir)
      .map((z) => ({ x: Math.max(-EDGE_X + 1.5, Math.min(EDGE_X - 1.5, z.x)), z: ctx.safe.minZ + 0.4, face: Math.PI, zone: z }));
    // يدخل من باب الدخول في الجدار الجانبي ويخرج من باب الجدار المقابل (لا من الجدار نفسه)
    const dz = doorZ(ctx);
    stops.unshift({ x: -dir * DOOR_IN, z: dz, via: true });
    stops.push({ x: dir * DOOR_IN, z: dz, via: true });
    stops.push({ x: dir * OUTSIDE_X, z: dz, exit: true });
    S.x = -dir * OUTSIDE_X;
    S.z = dz;
    S.yaw = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    S.route = stops;
    S.to = S.route.shift();
    S.gait = "Walking";
    S.state = "walk";
    show(true);
  }

  function show(on) {
    if (!S.root) return;
    S.shown = on;
    S.root.visible = on;
  }

  function reset() {
    S.state = "off";
    S.to = null;
    S.route = [];
    S.thumbed = false;
    S.faceTo = null;
    S.clock = 0;
    S.nextPass = FIRST_PASS;
    S.blockedT = 0;
    S.mission = null;
    if (S.ext) S.ext.visible = false;
    if (S.clipboard) S.clipboard.visible = true;
    show(false);
  }

  // هل يجب أن يفسح الطريق الآن؟ (لاعب أو رافعة أو مفتش قريب «أمامه» في اتجاه سيره؛ من بجانبه أو خلفه لا يوقفه)
  function blocker(ctx) {
    const d = (x, z) => Math.hypot(x - S.x, z - S.z);
    const tx = S.to ? S.to.x - S.x : Math.sin(S.yaw),
      tz = S.to ? S.to.z - S.z : Math.cos(S.yaw),
      tl = Math.hypot(tx, tz) || 1;
    const front = (x, z) => {
      const dd = d(x, z) || 1;
      return ((x - S.x) * tx + (z - S.z) * tz) / (tl * dd) > 0.45; // ضمن ~63° أمامه
    };
    if (ctx.px && d(ctx.px.x, ctx.px.z) < YIELD.player && front(ctx.px.x, ctx.px.z)) return ctx.px;
    if (ctx.driving && ctx.fk && d(ctx.fk.position.x, ctx.fk.position.z) < YIELD.forklift) return ctx.fk.position;
    const I = ctx.inspector;
    if (I && I.active && d(I.x, I.z) < YIELD.inspector && front(I.x, I.z)) return { x: I.x, z: I.z };
    // عامل نقل البضائع (ext-clear.js) وعربته
    for (const W of [window.ExtClear && ExtClear.state, window.ExtClear2 && ExtClear2.state]) if (W && W.shown && d(W.x, W.z) < 2.4 && front(W.x, W.z)) return { x: W.x, z: W.z };
    // طرد ظهر على الأرض أمامه: يقف ثم يلتف حوله (كما يتفاداه اللاعب)
    if (typeof floorItemNear === "function") {
      const fx = Math.sin(S.yaw),
        fz = Math.cos(S.yaw);
      const p = floorItemNear(S.x + fx * 0.8, S.z + fz * 0.8, 0.8);
      if (p) return p;
    }
    // عامل النظافة (ومكنسته أثناء الكنس): يقف إن كان أمامه مباشرة
    if (window.Janitor) {
      const fx = Math.sin(S.yaw),
        fz = Math.cos(S.yaw);
      for (const c of Janitor.solids()) if (d(c.x, c.z) < c.r + 1.1 && (c.x - S.x) * fx + (c.z - S.z) * fz > -0.2) return c;
    }
    return null;
  }

  function turnTo(yaw, dt, rate) {
    const dy = Math.atan2(Math.sin(yaw - S.yaw), Math.cos(yaw - S.yaw));
    S.yaw += dy * Math.min(1, dt * rate);
  }

  function update(dt, ctx) {
    if (!S.ready || !ctx) return;
    S.ctx = ctx;
    // خارج الوردية أو جهاز بطيء جداً: لا يظهر
    if (!ctx.run || ctx.lowPerf) {
      if (S.shown) show(false);
      if (!ctx.run) S.state = "off";
      return;
    }
    /* نشرة السلامة مفتوحة واللعبة متوقفة: لا يبقى الموظف متجمداً في منتصف خطوة.
       يقف منتبهاً (وقفة هادئة) ويلتفت نحو اللاعب، وحركته وحدها تمضي بزمن صغير ثابت. */
    /* ممر عبور إجباري (game.js: crewUnstick) */
    if (S.ghosting) {
      if (!S.shown) return;
      const g = S.to;
      if (g) turnTo(Math.atan2(g.x - S.x, g.z - S.z), dt, 5);
      play("Walking", FADE);
      if (S.actions.Walking) S.actions.Walking.setEffectiveTimeScale(1.25);
      S.blockedT = 0;
      if (S.mixer) S.mixer.update(dt);
      S.root.position.set(S.x, 0, S.z);
      S.root.rotation.y = S.yaw;
      return;
    }
    if (ctx.brief) {
      if (!S.shown) return;
      const adt = ctx.animDt || 0.016;
      play("Idle_3", 0.25);
      if (ctx.px) turnTo(Math.atan2(ctx.px.x - S.x, ctx.px.z - S.z), adt, 2.2);
      if (S.mixer) S.mixer.update(adt);
      S.root.position.set(S.x, 0, S.z);
      S.root.rotation.y = S.yaw;
      return;
    }

    if (dt <= 0) return;
    S.clock += dt;
    if (S.state === "respond") {
      missionStep(dt);
      if (S.state === "respond") {
        S.mixer.update(dt);
        place(dt);
        return;
      }
    }
    if (S.state === "off") {
      if (S.clock < S.nextPass || ctx.fireActive) return;
      S.nextPass = S.clock + PASS_EVERY;
      planPass(ctx);
    }

    // إنذار الحريق: يغادر من أقرب طرف ثم يختفي، ويعود بعد انتهاء الإنذار
    if (ctx.fireActive && S.state !== "leave" && S.state !== "gone") {
      S.state = "leave";
      const side = S.x < 0 ? -1 : 1;
      const dz = doorZ(ctx);
      S.to = Math.abs(S.x) < DOOR_IN ? { x: side * DOOR_IN, z: dz, via: true } : { x: side * OUTSIDE_X, z: dz, exit: true };
      S.route = [{ x: side * OUTSIDE_X, z: dz, exit: true }];
      S.gait = "Walking";
    }
    if (!ctx.fireActive && S.state === "gone") {
      S.state = "off"; // ينتظر موعد العبور التالي
      return;
    }
    if (S.state === "gone") return;

    let speed = 0;
    if (S.state === "walk" || S.state === "leave" || S.state === "enter") {
      const dx = S.to.x - S.x,
        dz = S.to.z - S.z,
        dist = Math.hypot(dx, dz);
      // مرّ قرب مخالفة سلامة: يتوقف ويلتفت إليها ويهز رأسه ثم يكمل (مرة واحدة لكل مخالفة)
      const hz = S.state === "walk" && window.Hazards ? Hazards.near(S.x, S.z, 3.4) : null;
      if (hz && !hz.clerk) {
        hz.clerk = true;
        S.state = "react";
        S.reactT = 0;
        S.faceTo = Math.atan2(hz.g.position.x - S.x, hz.g.position.z - S.z);
        play("Idle_3", 0.3);
        return;
      }
      const b = S.state === "leave" ? null : blocker(ctx);
      if (b) {
        // يقف ويلتفت نحو من أمامه؛ بعد لحظة يتنحّى جانباً ليدور حوله، وإن طال الانتظار جداً يترك هذه المحطة
        S.blockedT += dt;
        if (S.blockedT > 1.2) {
          const px_ = -dz / (dist || 1),
            pz_ = dx / (dist || 1);
          const sgn = (b.x - S.x) * px_ + (b.z - S.z) * pz_ > 0 ? -1 : 1; // بعيداً عن جهة العائق
          const sp = NATURAL.Walking * S.scale * 0.8 * dt;
          S.x += px_ * sgn * sp;
          S.z = Math.max(ctx.safe.minZ, Math.min(ctx.safe.maxZ, S.z + pz_ * sgn * sp));
          turnTo(Math.atan2(px_ * sgn, pz_ * sgn), dt, 5);
          play("Walking", FADE);
        } else {
          turnTo(Math.atan2(b.x - S.x, b.z - S.z), dt, 3);
          play("Idle_3", FADE);
        }
        if (S.blockedT > 4.5 && S.to && !S.to.via && !S.to.exit && S.route.length) {
          S.to = S.route.shift();
          S.blockedT = 0;
        }
      } else if (dist < 0.15) {
        if (S.to.via) {
          S.to = S.route.shift();
          return;
        }
        if (S.state === "leave" || S.to.exit) {
          S.state = S.state === "leave" ? "gone" : "off";
          show(false);
          return;
        }
        // وصل إلى منطقة: إن لم تعد فيها طرود يكمل طريقه، وإلا يكتب ملاحظة
        if (!S.to.zone.items.some(Boolean)) {
          S.to = S.route.shift();
          return;
        }
        S.state = "pause";
        S.pauseT = 5 + Math.random() * 2.5;
        play(S.actions.Writing ? "Writing" : "Listening_Gesture", 0.5);
      } else {
        S.blockedT = 0;
        const gait = S.state === "leave" ? "Walking" : S.gait;
        speed = NATURAL[gait] * S.scale * (S.state === "leave" ? 1.25 : 1);
        const step = Math.min(dist, speed * dt);
        S.x += (dx / dist) * step;
        S.z += (dz / dist) * step;
        turnTo(Math.atan2(dx, dz), dt, 6);
        play(gait, FADE);
        S.actions[gait].setEffectiveTimeScale(S.state === "leave" ? 1.25 : 1);
      }
    } else if (S.state === "react") {
      S.reactT += dt;
      turnTo(S.faceTo, dt, 6);
      if (S.reactT >= REACT_T) {
        S.state = "walk";
        S.faceTo = null;
      }
    } else if (S.state === "pause") {
      S.pauseT -= dt;
      if (S.faceTo !== null && S.faceTo !== undefined) turnTo(S.faceTo, dt, 4);
      else if (S.to.face !== null && S.to.face !== undefined) turnTo(S.to.face, dt, 3);
      // منطقة مرتّبة جيداً (3 طرود أو أكثر): يرفع إبهامه رضاً بعد أن ينهي ملاحظته
      if (S.pauseT <= 0 && !S.thumbed && S.actions.Agree_Gesture && S.to.zone && S.to.zone.items.filter(Boolean).length >= TIDY) {
        S.thumbed = true;
        S.faceTo = 0; // يلتفت نحو الكاميرا/اللاعب فيُرى إبهامه
        // المقطع كامله 13 ث من إيماءات متتابعة؛ نأخذ منه لحظة «اليد على الصدر ثم قبضة مرفوعة» فقط
        play("Agree_Gesture", 0.35);
        S.actions.Agree_Gesture.time = 1.7;
        S.pauseT = 1.9;
      }
      if (S.pauseT <= 0) {
        S.thumbed = false;
        S.faceTo = null;
        S.to = S.route.shift();
        S.gait = S.route.length ? "Texting_Walk" : "Walking";
        S.state = "walk";
      }
    }

    S.mixer.update(dt);
    // هز الرأس «لا» فوق حركة الوقوف: يميناً ويساراً مع غلاف ناعم يبدأ ويهدأ
    if (S.state === "react" && S.head) {
      const k = Math.min(1, S.reactT / REACT_T);
      S.head.rotateY(Math.sin(S.reactT * 12) * 0.38 * Math.sin(Math.PI * k));
    }
    place(dt);
  }
  function place(dt) {
    S.root.position.set(S.x, 0, S.z);
    S.root.rotation.y = S.yaw;
    S.root.updateMatrixWorld(true);
    const lift = Math.max(0, footLift());
    S.lift += (lift - S.lift) * Math.min(1, dt * 12);
    S.root.position.y = -S.lift;
  }

  /* ===== مهمة طارئة: يذهب مسرعاً إلى حريق صغير ويطفئه بطفايته (small-fire.js) =====
     cb('spray') حين يبدأ الرش، cb('abort') إن تعذّر الوصول. يغادر حين تنطفئ النار. */
  const RUSH = 2.95; // مشي سريع بدل الجري (لا يوجد مقطع جري) — يصل إلى المهمة بسرعة
  const STAND = 2.3; // مسافة الرش من مركز النار
  function extProp() {
    if (S.ext || !S.root) return S.ext;
    const src = window.Hazards && Hazards.extinguisher && Hazards.extinguisher();
    if (!src) return null;
    const e = src.clone(true);
    e.position.set(0, 0, 0);
    e.rotation.set(0, 0, 0);
    e.scale.setScalar(1.35);
    e.updateMatrixWorld(true);
    S.extTop = new THREE.Box3().setFromObject(e).max.y; // ارتفاع الطفاية بالأمتار
    e.scale.setScalar(1.35 / S.scale);
    e.rotation.set(0, Math.PI, 0);
    extPose(e, false);
    e.visible = false;
    S.root.add(e);
    S.ext = e;
    return e;
  }
  // باليد اليمنى أثناء المشي، وأمامه مرفوعة أثناء الرش (بوحدات المجسّم قبل مقياس الجذر)
  function extPose(e, spraying) {
    const k = 1 / S.scale,
      top = spraying ? 1.9 : 1.6;
    e.position.set((spraying ? -0.05 : -0.48) * k, (top - (S.extTop || 1)) * k, (spraying ? 0.75 : 0.15) * k);
  }
  function respond(x, z, cb, opts) {
    const ctx = S.ctx;
    if (!S.ready || !S.root || !ctx || ctx.lowPerf || ctx.fireActive) return false;
    const dz = doorZ(ctx);
    const side = x < 0 ? -1 : 1;
    const outside = !S.shown || S.state === "off" || S.state === "gone";
    if (outside) {
      // يدخل من الباب الجانبي الأقرب إلى النار
      S.x = side * OUTSIDE_X;
      S.z = dz;
      S.yaw = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      show(true);
    }
    const route = [];
    const via = ((opts && opts.via) || []).map((p) => ({ x: p.x, z: p.z, via: true }));
    if (outside || Math.abs(S.x) > DOOR_IN) route.push({ x: side * DOOR_IN, z: dz, via: true }, ...via);
    else if (via.length) route.push({ x: via[via.length - 1].x, z: S.z, via: true }, via[via.length - 1]);
    else route.push({ x: x - side * STAND * 1.1, z: S.z, via: true }); // على طول الممر الذي يمشي فيه ثم نحو النار
    if (opts && opts.stand) route.push({ x: opts.stand.x, z: opts.stand.z, stand: true });
    S.mission = { x, z, cb, phase: "go", t: 0 };
    S.route = route;
    S.to = S.route.shift();
    S.state = "respond";
    S.faceTo = null;
    if (S.clipboard) S.clipboard.visible = false;
    const e = extProp();
    if (e) e.visible = true;
    return true;
  }
  function release() {
    if (S.state !== "respond") return;
    endMission();
  }
  function endMission() {
    S.mission = null;
    if (S.ext) {
      S.ext.visible = false;
      extPose(S.ext, false);
    }
    if (S.clipboard) S.clipboard.visible = true;
    const ctx = S.ctx;
    const side = S.x < 0 ? -1 : 1;
    const dz = ctx ? doorZ(ctx) : 6;
    S.state = "leave";
    S.to = { x: side * DOOR_IN, z: dz, via: true };
    S.route = [{ x: side * OUTSIDE_X, z: dz, exit: true }];
    S.gait = "Walking";
  }
  function missionStep(dt) {
    const M = S.mission;
    if (!M) return endMission();
    const active = window.SmallFire && SmallFire.active;
    if (!active) return endMission();
    M.t += dt;
    if (M.phase === "go") {
      if (!S.to) {
        // نقطة الرش: على بعد STAND من النار من جهة قدومه
        const dx = S.x - M.x,
          dz = S.z - M.z,
          d = Math.hypot(dx, dz) || 1;
        S.to = { x: M.x + (dx / d) * STAND, z: M.z + (dz / d) * STAND, stand: true };
      }
      const dx = S.to.x - S.x,
        dz = S.to.z - S.z,
        dist = Math.hypot(dx, dz);
      if (dist < 0.2) {
        if (S.to.stand) {
          M.phase = "spray";
          if (S.ext) extPose(S.ext, true);
          if (M.cb) M.cb("spray");
        } else S.to = S.route.shift() || null;
        return;
      }
      const sp = NATURAL.Walking * S.scale * RUSH;
      const step = Math.min(dist, sp * dt);
      S.x += (dx / dist) * step;
      S.z += (dz / dist) * step;
      turnTo(Math.atan2(dx, dz), dt, 8);
      play("Walking", FADE);
      S.actions.Walking.setEffectiveTimeScale(RUSH * 0.8);
      if (M.t > 30 && M.cb) {
        M.cb("abort");
        M.cb = null;
      }
    } else {
      play("Idle_3", 0.25);
      turnTo(Math.atan2(M.x - S.x, M.z - S.z), dt, 8);
    }
  }

  window.AmbientStaff = {

    /* مخرج أخير حين يتكرر التعليق: يغادر من أقرب باب ويعود في العبور التالي */
    bail() {
      const side = S.x < 0 ? -1 : 1;
      const dz = S.ctx ? doorZ(S.ctx) : 5.8;
      S.state = "leave";
      S.gait = "Walking";
      S.to = { x: side * OUTSIDE_X, z: dz, exit: true };
      S.route = [{ x: side * OUTSIDE_X, z: dz, exit: true }];
      S.blockedT = 0;
    },    respond,
    release,
    load,
    update,
    reset,
    state: S,
    grip: GRIP,
  };
})();
