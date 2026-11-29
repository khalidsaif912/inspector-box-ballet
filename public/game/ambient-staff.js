/* ===== موظف متجول (دور ثانوي) =====
   موظف يحمل دفتراً يتجول في ممرات المشاة الآمنة، يقف أمام مناطق الفرز ليراجع دفتره ثم يكمل.
   لا يعطي نقاطاً ولا يخصمها ولا يتكلم: دوره أن يجعل المستودع حيّاً فقط.

   منفصل عن منطق اللعبة: game.js يستدعي AmbientStaff.update(dt, ctx) مرة كل إطار و reset() مع كل وردية.
   - يظهر بعد قليل من بدء الوردية (APPEAR_AT) داخلاً من طرف المستودع.
   - يمشي في ممر المشاة الآمن نفسه الذي يستعمله المفتش، فلا يدخل مناطق الفرز ولا الحزام.
   - يتوقف ويفسح الطريق للاعب وللرافعة الشوكية وللمفتش.
   - عند إنذار الحريق يخرج من المستودع، ويعود بعد انتهائه.
   - dt = 0 حين تتجمد اللعبة (أسئلة، ألغاز)، فيتجمد معها.
   الملف game/models/clerk.glb (Meshy، هيكل Mixamo): Walking · Texting_Walk · Idle_3 · Listening_Gesture · Hand_on_Hip_Gesture */
(function () {
  "use strict";

  const H = 3.15; // قامة الموظف في اللعبة (مثل المفتش تقريباً)
  const APPEAR_AT = 18; // ثانية بعد بداية الوردية
  const FADE = 0.3;
  // السرعة الطبيعية لكل مشية بأمتار المجسّم (مقيسة من حركة القدم أثناء ملامسة الأرض)
  const NATURAL = { Walking: 1.21, Texting_Walk: 1.04 };
  const YIELD = { player: 2.4, forklift: 5.5, inspector: 3.2 };
  const EDGE_X = 33;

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
    away: false,
    lastStop: -1,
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

  // نقاط التوقف: أمام كل منطقة فرز على حافة الممر الآمن، ونقاط متفرقة في الممر نفسه
  function pickStop(ctx) {
    const safe = ctx.safe;
    const zones = (ctx.zones || []).filter((z) => z.k !== "fod");
    const near = Math.random() < 0.6; // نميل إلى مكان قريب من اللاعب ليراه
    const pool = [];
    zones.forEach((z) => pool.push({ x: z.x, z: safe.minZ + 0.4, face: Math.PI, read: true }));
    for (let i = 0; i < 6; i++)
      pool.push({ x: -28 + Math.random() * 56, z: safe.zebraZ + (Math.random() - 0.5) * 2.4, face: null, read: Math.random() < 0.5 });
    let cand = pool.filter((p, i) => i !== S.lastStop && Math.abs(p.x - S.x) > 4);
    if (near) {
      const n = cand.filter((p) => Math.abs(p.x - ctx.px.x) < 14);
      if (n.length) cand = n;
    }
    const p = cand[Math.floor(Math.random() * cand.length)] || pool[0];
    S.lastStop = pool.indexOf(p);
    p.x = Math.max(-EDGE_X + 1.5, Math.min(EDGE_X - 1.5, p.x));
    p.z = Math.max(safe.minZ + 0.3, Math.min(safe.maxZ - 0.3, p.z));
    return p;
  }

  function show(on) {
    if (!S.root) return;
    S.shown = on;
    S.root.visible = on;
  }

  function reset() {
    S.state = "off";
    S.to = null;
    S.away = false;
    S.blockedT = 0;
    show(false);
  }

  function enter(ctx) {
    const fromLeft = Math.random() < 0.5;
    S.x = fromLeft ? -EDGE_X : EDGE_X;
    S.z = ctx.safe.zebraZ;
    S.yaw = fromLeft ? Math.PI / 2 : -Math.PI / 2;
    S.state = "walk";
    S.to = pickStop(ctx);
    S.gait = "Walking";
    show(true);
  }

  // هل يجب أن يفسح الطريق الآن؟ (لاعب أو رافعة أو مفتش قريب أمامه)
  function blocker(ctx) {
    const d = (x, z) => Math.hypot(x - S.x, z - S.z);
    if (ctx.px && d(ctx.px.x, ctx.px.z) < YIELD.player) return ctx.px;
    if (ctx.driving && ctx.fk && d(ctx.fk.position.x, ctx.fk.position.z) < YIELD.forklift) return ctx.fk.position;
    const I = ctx.inspector;
    if (I && I.active && d(I.x, I.z) < YIELD.inspector) return { x: I.x, z: I.z };
    return null;
  }

  function turnTo(yaw, dt, rate) {
    const dy = Math.atan2(Math.sin(yaw - S.yaw), Math.cos(yaw - S.yaw));
    S.yaw += dy * Math.min(1, dt * rate);
  }

  function update(dt, ctx) {
    if (!S.ready || !ctx) return;
    // خارج الوردية أو جهاز بطيء جداً: لا يظهر
    if (!ctx.run || ctx.lowPerf) {
      if (S.shown) show(false);
      if (!ctx.run) S.state = "off";
      return;
    }
    if (S.state === "off") {
      if (ctx.evtT < APPEAR_AT) return;
      enter(ctx);
    }
    if (dt <= 0) return;

    // إنذار الحريق: يغادر من أقرب طرف ثم يختفي، ويعود بعد انتهاء الإنذار
    if (ctx.fireActive && S.state !== "leave" && S.state !== "gone") {
      S.state = "leave";
      S.to = { x: S.x < 0 ? -EDGE_X - 2 : EDGE_X + 2, z: ctx.safe.zebraZ };
      S.gait = "Walking";
    }
    if (!ctx.fireActive && S.state === "gone") {
      S.state = "off";
      return;
    }
    if (S.state === "gone") return;

    let speed = 0;
    if (S.state === "walk" || S.state === "leave" || S.state === "enter") {
      const dx = S.to.x - S.x,
        dz = S.to.z - S.z,
        dist = Math.hypot(dx, dz);
      const b = S.state === "leave" ? null : blocker(ctx);
      if (b) {
        // يقف ويلتفت قليلاً نحو من أمامه؛ إن طال الانتظار يغيّر وجهته
        S.blockedT += dt;
        turnTo(Math.atan2(b.x - S.x, b.z - S.z), dt, 3);
        play("Idle_3", FADE);
        if (S.blockedT > 2.5) {
          S.to = pickStop(ctx);
          S.blockedT = 0;
        }
      } else if (dist < 0.15) {
        if (S.state === "leave") {
          S.state = "gone";
          show(false);
          return;
        }
        S.state = "pause";
        S.pauseT = 4 + Math.random() * 4;
        S.pauseClip = S.to.read ? (Math.random() < 0.8 ? "Listening_Gesture" : "Hand_on_Hip_Gesture") : "Idle_3";
        play(S.pauseClip, 0.4);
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
    } else if (S.state === "pause") {
      S.pauseT -= dt;
      if (S.to.face !== null && S.to.face !== undefined) turnTo(S.to.face, dt, 3);
      if (S.pauseT <= 0) {
        S.to = pickStop(ctx);
        S.gait = S.to.read ? "Texting_Walk" : Math.random() < 0.5 ? "Texting_Walk" : "Walking";
        S.state = "walk";
      }
    }

    S.mixer.update(dt);
    S.root.position.set(S.x, 0, S.z);
    S.root.rotation.y = S.yaw;
    S.root.updateMatrixWorld(true);
    const lift = Math.max(0, footLift());
    S.lift += (lift - S.lift) * Math.min(1, dt * 12);
    S.root.position.y = -S.lift;
  }

  window.AmbientStaff = {
    load,
    update,
    reset,
    state: S,
    grip: GRIP,
  };
})();
