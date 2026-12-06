/* ===== عامل النظافة (دور ثانوي) =====
   يدخل المستودع من أحد البابين الجانبيين ومكنسته في يده، يختار بقعاً فارغة قرب الحزام أو أمام المناطق ويكنسها،
   يلتقط أحياناً شيئاً من الأرض، ويلوّح للاعب إذا اقترب منه، ثم يخرج من أقرب باب ويعود بعد مدة.
   لا يعطي نقاطاً ولا يخصمها: دوره أن يجعل المستودع حيّاً فقط.

   منفصل عن منطق اللعبة: game.js يستدعي Janitor.update(dt, ctx) كل إطار و reset() مع كل وردية.
   أهم قاعدة: لا يتداخل مع أي شيء.
   - يخطط مساره على شبكة (A*) تتجنب الجدران والأعمدة والرافعة المتوقفة والطرود على الأرض (ctx.blockedAt).
   - لا يخطو خطوة تُدخله في اللاعب أو الرافعة أو المفتش أو الموظف المتجول أو «الفتّان» أو مخالفة سلامة أو حريق.
   - يفسح الطريق لمن أمامه؛ وإن طال الانتظار يعيد التخطيط حوله. أمام الرافعة المتحركة يبتعد فوراً.
   - إذا اقترب أحد من بقعة كنسه يترك البقعة وينتقل إلى أخرى بعيدة.
   - جسده (ومكنسته أثناء الكنس) صلب للاعب وللرافعة: game.js يقرأ Janitor.solids() في resolvePlayerCollisions.
   - عند إنذار الحريق يخرج من المستودع، ويعود بعد انتهائه. dt = 0 حين تتجمد اللعبة فيتجمد معها.
   الملف game/models/janitor.glb (Meshy، هيكل Mixamo + عظمة Broom):
   Idle_3 · Walking · Running · Sweeping · Big_Wave_Hello · Male_Bend_Over_Pick_Up */
(function () {
  "use strict";

  const H = 3.15; // قامته في اللعبة (مثل الموظف المتجول)
  const FIRST_VISIT = 22; // ثانية بعد بداية الوردية (أنشط: يبدأ مبكراً)
  const VISIT_EVERY = 45; // يعود بعد خروجه بهذه المدة (أنشط)
  const SPOTS_PER_VISIT = 4;
  const SWEEP_T = [6, 9.5]; // مدة الكنس في البقعة (أقصر: يتنقل أكثر)
  const FADE = 0.3;
  const WALK_SPEED = 1.21; // سرعة مقطع المشي بأمتار المجسّم
  // أنصاف الأقطار بوحدات المشهد
  const R_BODY = 0.6;
  const R_BROOM = 0.75; // دائرة المكنسة أثناء الكنس، أمامه بمسافة BROOM_AHEAD
  const BROOM_AHEAD = 1.0;
  const GAP = 0.35; // هامش إضافي بينه وبين أي جسم
  // من يجعله يترك بقعته أو يبتعد عن طريقه
  const NEAR = { player: 1.9, forklift: 3.5, inspector: 1.4, staff: 0.9, fire: 2 };
  const WAVE_R = 4.2; // يلوّح للاعب إذا اقترب ضمن هذا المدى
  const WAVE_EVERY = 45;
  // منطقة عمله: الأرضية المفتوحة بين المناطق والحزام (لا يدخل مناطق الفرز ولا أقفاص المواد الخطرة)
  const AREA = { minX: -31, maxX: 31, minZ: -5.0, maxZ: 9.6 };
  // شريطا الكنس: أمام الحزام وأمام المناطق، خارج ممر المشاة الذي يعبره المفتش والموظفون
  const BANDS = [
    { minZ: 7.2, maxZ: 8.8 },
    { minZ: -4.5, maxZ: -3.3 },
  ];
  const OUTSIDE_X = 38;
  const DOOR_IN = 30;
  const CELL = 0.5;

  const S = {
    root: null,
    model: null,
    mixer: null,
    actions: {},
    cur: null,
    scale: 1,
    ready: false,
    shown: false,
    state: "off", // off · enter · walk · sweep · pick · wave · wait · leave · gone
    x: 0,
    z: 0,
    yaw: 0,
    path: [],
    goal: null,
    after: null, // ما يفعله عند الوصول: sweep · exit
    timer: 0,
    blockedT: 0,
    spotsLeft: 0,
    clock: 0,
    next: FIRST_VISIT,
    lastWave: -1e9,
    replanT: 0,
    feet: [],
    feetRest: [],
    lift: 0,
    // المكنسة
    broomBone: null,
    sweepTrack: null,
    hand: null,
    park: null, // مصفوفة المكنسة المسنودة على الأرض (أثناء التلويح والالتقاط)
    parkW: 0,
  };
  const V = new THREE.Vector3();
  const tmpM = new THREE.Matrix4();
  const tmpQ = new THREE.Quaternion();

  /* ---------- التحميل ---------- */
  function load(url) {
    return new Promise((resolve, reject) => {
      if (!THREE.GLTFLoader) return reject(new Error("GLTFLoader missing"));
      new THREE.GLTFLoader().load(
        url,
        (gltf) => {
          const model = gltf.scene;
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
            if (o.isBone && /RightHand$/.test(o.name)) S.hand = o;
            if (o.isBone && /Head$/.test(o.name)) S.head = o;
            if (o.isBone && o.name === "Broom") S.broomBone = o;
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

          const mixer = new THREE.AnimationMixer(model);
          (gltf.animations || []).forEach((clip) => {
            // المكنسة يحركها هذا الملف (في اليد، مسنودة، أو من مقطع الكنس)، فنأخذ مسارها ونحذفه من المقاطع
            const keep = [];
            clip.tracks.forEach((t) => {
              if (/^Broom\./.test(t.name)) {
                if (clip.name === "Sweeping") (S.sweepTrack = S.sweepTrack || {})[t.name.split(".")[1]] = t.createInterpolant();
                return;
              }
              // في مكانه: المحاكاة تحرّك الجسم، نلغي أي انزياح أفقي للحوض
              if (/Hips\.position$/.test(t.name)) {
                const v = t.values,
                  x0 = v[0],
                  z0 = v[2];
                for (let i = 0; i < v.length; i += 3) {
                  v[i] = x0;
                  v[i + 2] = z0;
                }
              }
              keep.push(t);
            });
            clip.tracks = keep;
            const a = mixer.clipAction(clip);
            a.enabled = true;
            a.setEffectiveWeight(0);
            a.play();
            S.actions[clip.name] = a;
          });
          if (!S.actions.Idle_3 || !S.actions.Walking || !S.actions.Sweeping) return reject(new Error(url + ": clips missing"));
          ["Big_Wave_Hello", "Male_Bend_Over_Pick_Up"].forEach((n) => {
            if (S.actions[n]) {
              S.actions[n].setLoop(THREE.LoopOnce);
              S.actions[n].clampWhenFinished = true;
            }
          });
          S.mixer = mixer;
          S.model = model;
          S.root = root;
          play("Idle_3", 0);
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
    to.setEffectiveTimeScale(1);
    to.setEffectiveWeight(1);
    if (from && fade) to.crossFadeFrom(from, fade, true);
    else if (from) from.setEffectiveWeight(0);
    S.cur = next;
  }

  function show(on) {
    if (!S.root) return;
    S.shown = on;
    S.root.visible = on;
  }

  /* ---------- من حوله: كل جسم متحرك أو مؤقت لا يجوز أن يدخل فيه ---------- */
  // كل عنصر: { x, z, r, kind, moving } — الرافعة المتحركة دائرة تغطي صندوقها كاملاً
  function agents(ctx) {
    const out = [];
    if (ctx.px && !ctx.driving) out.push({ x: ctx.px.x, z: ctx.px.z, r: 0.45, kind: "player", moving: true });
    if (ctx.fk) {
      const fh = ctx.fkHalf || { hx: 1.6, hz: 1.6 };
      out.push({ x: ctx.fk.position.x, z: ctx.fk.position.z, r: Math.hypot(fh.hx, fh.hz) * (ctx.driving ? 1.15 : 1), kind: "forklift", moving: !!ctx.driving });
    }
    const I = ctx.inspector;
    if (I && I.active && (!I.g || I.g.visible)) out.push({ x: I.x, z: I.z, r: 0.8, kind: "inspector", moving: true });
    const c = window.AmbientStaff && AmbientStaff.state;
    if (c && c.shown) out.push({ x: c.x, z: c.z, r: 0.6, kind: "staff", moving: true });
    const r = window.Reporter && Reporter.state;
    if (r && r.shown) out.push({ x: r.x, z: r.z, r: 0.55, kind: "staff", moving: true });
    for (const w of [window.ExtClear && ExtClear.state, window.ExtClear2 && ExtClear2.state]) if (w && w.shown) out.push({ x: w.x, z: w.z, r: 1.1, kind: "staff", moving: true }); // عاملا نقل البضائع وعربتاهما
    const hz = window.Hazards && Hazards.active;
    if (hz && hz.g) out.push({ x: hz.g.position.x, z: hz.g.position.z, r: 1.4, kind: "hazard", moving: false });
    const f = window.SmallFire && SmallFire.active && SmallFire.state && SmallFire.state.g;
    if (f) out.push({ x: f.position.x, z: f.position.z, r: 3.2, kind: "fire", moving: false });
    return out;
  }
  // دوائر جسده (وجسم المكنسة أثناء الكنس) — تُستعمل لصلابته ولفحص التداخل
  function myCircles(x, z, yaw, sweeping) {
    const c = [{ x, z, r: R_BODY }];
    if (sweeping) c.push({ x: x + Math.sin(yaw) * BROOM_AHEAD, z: z + Math.cos(yaw) * BROOM_AHEAD, r: R_BROOM });
    return c;
  }
  // أصغر مسافة فاصلة بين دوائره وبين الأجسام (سالبة = تداخل)
  function clearance(list, x, z, yaw, sweeping, skip) {
    let m = 1e9;
    for (const mc of myCircles(x, z, yaw, sweeping))
      for (const a of list) {
        if (a === skip) continue;
        m = Math.min(m, Math.hypot(mc.x - a.x, mc.z - a.z) - mc.r - a.r);
      }
    return m;
  }
  function staticFree(ctx, x, z, r) {
    if (x < AREA.minX || x > AREA.maxX || z < AREA.minZ || z > AREA.maxZ) return false;
    return !(ctx.blockedAt && ctx.blockedAt(x, z, r));
  }

  /* ---------- تخطيط المسار: A* على شبكة الأرضية ---------- */
  const NX = Math.round((AREA.maxX - AREA.minX) / CELL) + 1;
  const NZ = Math.round((AREA.maxZ - AREA.minZ) / CELL) + 1;
  const occ = new Uint8Array(NX * NZ);
  const cx = (i) => AREA.minX + i * CELL;
  const cz = (j) => AREA.minZ + j * CELL;
  const ci = (x) => Math.max(0, Math.min(NX - 1, Math.round((x - AREA.minX) / CELL)));
  const cj = (z) => Math.max(0, Math.min(NZ - 1, Math.round((z - AREA.minZ) / CELL)));

  function buildGrid(ctx, avoid) {
    for (let j = 0; j < NZ; j++)
      for (let i = 0; i < NX; i++) {
        const x = cx(i),
          z = cz(j);
        let b = !staticFree(ctx, x, z, R_BODY + 0.1);
        if (!b && avoid)
          for (const a of avoid)
            if (Math.hypot(x - a.x, z - a.z) < R_BODY + a.r + GAP) {
              b = true;
              break;
            }
        occ[j * NX + i] = b ? 1 : 0;
      }
  }
  function nearestFree(i, j) {
    if (!occ[j * NX + i]) return [i, j];
    for (let r = 1; r < 12; r++)
      for (let dj = -r; dj <= r; dj++)
        for (let di = -r; di <= r; di++) {
          if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
          const a = i + di,
            b = j + dj;
          if (a >= 0 && b >= 0 && a < NX && b < NZ && !occ[b * NX + a]) return [a, b];
        }
    return null;
  }
  function lineFree(x0, z0, x1, z1) {
    const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / (CELL * 0.5));
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      if (occ[cj(z0 + (z1 - z0) * t) * NX + ci(x0 + (x1 - x0) * t)]) return false;
    }
    return true;
  }
  const gScore = new Float32Array(NX * NZ),
    from = new Int32Array(NX * NZ),
    closed = new Uint8Array(NX * NZ);
  function astar(sx, sz, gx, gz) {
    let s = [ci(sx), cj(sz)];
    const g = nearestFree(ci(gx), cj(gz));
    if (!g) return null;
    // يسمح بالبدء من خلية مشغولة (قد يكون ملاصقاً لطرد) فيخرج منها أولاً
    const startOcc = occ[s[1] * NX + s[0]];
    occ[s[1] * NX + s[0]] = 0;
    gScore.fill(1e9);
    from.fill(-1);
    closed.fill(0);
    const goal = g[1] * NX + g[0],
      start = s[1] * NX + s[0];
    const heap = [[0, start]];
    gScore[start] = 0;
    const hEst = (k) => {
      const dx = Math.abs((k % NX) - g[0]),
        dz = Math.abs(((k / NX) | 0) - g[1]);
      return Math.max(dx, dz) + 0.414 * Math.min(dx, dz);
    };
    const push = (e) => {
      heap.push(e);
      let i = heap.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heap[p][0] <= heap[i][0]) break;
        [heap[p], heap[i]] = [heap[i], heap[p]];
        i = p;
      }
    };
    const pop = () => {
      const top = heap[0],
        last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        let i = 0;
        for (;;) {
          const l = 2 * i + 1,
            r = l + 1;
          let m = i;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
          if (m === i) break;
          [heap[m], heap[i]] = [heap[i], heap[m]];
          i = m;
        }
      }
      return top;
    };
    let found = false,
      guard = 0;
    while (heap.length && guard++ < 20000) {
      const k = pop()[1];
      if (closed[k]) continue;
      closed[k] = 1;
      if (k === goal) {
        found = true;
        break;
      }
      const i = k % NX,
        j = (k / NX) | 0;
      for (let dj = -1; dj <= 1; dj++)
        for (let di = -1; di <= 1; di++) {
          if (!di && !dj) continue;
          const a = i + di,
            b = j + dj;
          if (a < 0 || b < 0 || a >= NX || b >= NZ) continue;
          const n = b * NX + a;
          if (occ[n] || closed[n]) continue;
          if (di && dj && (occ[j * NX + a] || occ[b * NX + i])) continue; // لا يقطع الزوايا
          const ng = gScore[k] + (di && dj ? 1.414 : 1);
          if (ng < gScore[n]) {
            gScore[n] = ng;
            from[n] = k;
            push([ng + hEst(n), n]);
          }
        }
    }
    occ[start] = startOcc;
    if (!found) return null;
    const pts = [];
    for (let k = goal; k !== -1 && k !== start; k = from[k]) pts.push({ x: cx(k % NX), z: cz((k / NX) | 0) });
    pts.reverse();
    if (pts.length) pts[pts.length - 1] = { x: gx, z: gz };
    // تنعيم: يتخطى النقاط التي يُرى ما بعدها مباشرة
    const out = [];
    let ax = sx,
      az = sz,
      i = 0;
    while (i < pts.length) {
      let far = i;
      for (let k = pts.length - 1; k > i; k--)
        if (lineFree(ax, az, pts[k].x, pts[k].z)) {
          far = k;
          break;
        }
      out.push(pts[far]);
      ax = pts[far].x;
      az = pts[far].z;
      i = far + 1;
    }
    return out;
  }
  function planTo(ctx, x, z, avoid) {
    buildGrid(ctx, avoid);
    const p = astar(S.x, S.z, x, z);
    if (!p) return false;
    S.path = p;
    S.blockedT = 0;
    return true;
  }

  /* ---------- اختيار بقعة كنس فارغة ---------- */
  function spotOk(ctx, list, x, z, yaw) {
    const bx = x + Math.sin(yaw) * BROOM_AHEAD,
      bz = z + Math.cos(yaw) * BROOM_AHEAD;
    if (!staticFree(ctx, x, z, R_BODY + 0.25) || !staticFree(ctx, bx, bz, R_BROOM + 0.2)) return false;
    for (const a of list) {
      const need = a.kind === "forklift" ? (a.moving ? 7 : 1.2) : a.kind === "player" ? 5 : a.kind === "fire" ? 3 : 1.6;
      if (clearance([a], x, z, yaw, true) < need) return false;
    }
    return true;
  }
  /* المستودع ثلاثة أقسام (يسار · وسط · يمين). كل زيارة تمرّ بها كلها: يبدأ بقسم الباب الذي دخل منه
     ثم الوسط ثم الجهة الأخرى، فلا يبقى في جهة واحدة طوال الوردية */
  const SECTORS = [
    [-27, -9],
    [-9, 9],
    [9, 27],
  ];
  function pickSpot(ctx, awayFrom) {
    const sec = S.sectors && S.sectors.length ? SECTORS[S.sectors[0]] : null;
    return pickIn(ctx, awayFrom, sec) || (sec ? pickIn(ctx, awayFrom, null) : null);
  }
  function pickIn(ctx, awayFrom, sec) {
    const list = agents(ctx);
    const x0 = sec ? sec[0] : -27,
      xw = sec ? sec[1] - sec[0] : 54;
    let best = null;
    for (let n = 0; n < 60; n++) {
      const B = BANDS[Math.random() < 0.6 ? 0 : 1];
      const x = x0 + Math.random() * xw,
        z = B.minZ + Math.random() * (B.maxZ - B.minZ);
      const yaw = Math.random() < 0.5 ? Math.PI / 2 : -Math.PI / 2; // يكنس موازياً للحزام
      if (!spotOk(ctx, list, x, z, yaw)) continue;
      // يفضّل بقعة قريبة منه (لا يعبر المستودع كله) وبعيدة عن سبب انتقاله
      let score = -Math.hypot(x - S.x, z - S.z) * (sec ? 0.25 : 0.6) + Math.random() * 4;
      if (awayFrom) score += Math.min(14, Math.hypot(x - awayFrom.x, z - awayFrom.z)) * 1.5;
      if (!best || score > best.score) best = { x, z, yaw, score };
    }
    return best;
  }

  /* ---------- الحالات ---------- */
  const doorZ = (ctx) => Math.min((ctx.safe && ctx.safe.maxZ) || 5.8, ctx.door || 6);

  function startVisit(ctx) {
    const side = S.task ? (S.task.x > 0 ? 1 : -1) : ctx.px ? (ctx.px.x > 0 ? -1 : 1) : Math.random() < 0.5 ? -1 : 1; // يدخل من الجهة البعيدة عن اللاعب (وبالبلاغ: من الجهة الأقرب للمخالفة)
    const dz = doorZ(ctx);
    // لا يدخل إن كان الباب مسدوداً الآن (رافعة أو أحد عند الباب)
    const list = agents(ctx);
    if (!S.task && clearance(list, side * DOOR_IN, dz, 0, false) < 1.2) return false;
    S.x = side * OUTSIDE_X;
    S.z = dz;
    S.yaw = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    S.path = [{ x: side * DOOR_IN, z: dz }];
    S.state = "enter";
    S.spotsLeft = SPOTS_PER_VISIT;
    S.sectors = side < 0 ? [0, 1, 2] : [2, 1, 0];
    S.park = null;
    S.parkW = 0;
    show(true);
    return true;
  }
  /* بلاغ من اللاعب عن مخالفة تحتاج تنظيفاً (hazards.js): يأتي إليها ويكنسها ثم يبلّغ بانتهاء العمل */
  function goTask(ctx) {
    const t = S.task;
    const list = agents(ctx);
    let best = null;
    for (let k = 0; k < 12; k++) {
      const ang = (k / 12) * Math.PI * 2;
      for (const d of [1.5, 2.1]) {
        const x = t.x + Math.cos(ang) * d,
          z = t.z + Math.sin(ang) * d;
        if (!staticFree(ctx, x, z, R_BODY + 0.1)) continue;
        const sc = Math.hypot(x - S.x, z - S.z) + (clearance(list, x, z, 0, false) < GAP ? 20 : 0);
        if (!best || sc < best.sc) best = { x, z, sc };
      }
    }
    const sp = best || { x: t.x + 1.6, z: t.z };
    sp.yaw = Math.atan2(t.x - sp.x, t.z - sp.z);
    if (!planTo(ctx, sp.x, sp.z, list.filter((a) => !a.moving))) S.path = [{ x: sp.x, z: sp.z }];
    S.goal = sp;
    S.after = "task";
    S.state = "walk";
    S.working = false;
  }
  function finishTask() {
    const cb = S.task && S.task.cb;
    S.task = null;
    S.working = false;
    S.spotsLeft = 1;
    if (cb) cb();
  }
  function task(spot, cb) {
    if (!S.ready || S.task || !S.ctx || S.ctx.fireActive || S.ctx.lowPerf || S.after === "exit" || S.state === "gone") return false;
    S.taskT = 0;
    S.task = { x: spot.x, z: spot.z, cb };
    if (S.state === "off") S.next = S.clock;
    else if (S.state !== "enter") goTask(S.ctx);
    return true;
  }
  function goSweep(ctx, awayFrom) {
    if (S.task) return goTask(ctx);
    const sp = S.spotsLeft > 0 ? pickSpot(ctx, awayFrom) : null;
    if (!sp) return goExit(ctx);
    if (!planTo(ctx, sp.x, sp.z, agents(ctx).filter((a) => !a.moving))) return goExit(ctx);
    S.goal = sp;
    S.after = "sweep";
    S.state = "walk";
  }
  function goExit(ctx) {
    const side = S.x < 0 ? -1 : 1;
    const dz = doorZ(ctx);
    S.goal = { x: side * DOOR_IN, z: dz };
    S.after = "exit";
    S.state = "walk";
    if (Math.abs(S.x) >= DOOR_IN - 0.2) S.path = [{ x: side * OUTSIDE_X, z: dz }];
    else if (!planTo(ctx, S.goal.x, S.goal.z, agents(ctx).filter((a) => !a.moving))) S.path = [{ x: S.goal.x, z: S.goal.z }];
  }
  // يبتعد عن خطر قريب (رافعة متحركة غالباً): أقرب خلية حرة بعيدة عنه
  function evade(ctx, a) {
    const list = agents(ctx);
    let best = null;
    for (let k = 0; k < 24; k++) {
      const ang = (k / 24) * Math.PI * 2,
        d = 2 + (k % 3) * 1.2;
      const x = S.x + Math.cos(ang) * d,
        z = S.z + Math.sin(ang) * d;
      if (!staticFree(ctx, x, z, R_BODY + 0.15)) continue;
      if (clearance(list, x, z, 0, false) < GAP) continue;
      const score = Math.hypot(x - a.x, z - a.z) * 2 - d;
      if (!best || score > best.score) best = { x, z, score };
    }
    if (!best) return false;
    S.path = [best];
    S.goal = null;
    S.after = "resume";
    S.state = "walk";
    S.waitFor = a.kind;
    return true;
  }

  function turnTo(yaw, dt, rate) {
    const dy = Math.atan2(Math.sin(yaw - S.yaw), Math.cos(yaw - S.yaw));
    S.yaw += dy * Math.min(1, dt * rate);
  }

  // أخطر جسم قريب يستدعي ترك البقعة أو الابتعاد
  function threat(list, sweeping) {
    let worst = null,
      wd = 1e9;
    for (const a of list) {
      if (!a.moving && a.kind !== "fire") continue;
      const lim = NEAR[a.kind] || 2;
      const d = clearance([a], S.x, S.z, S.yaw, sweeping);
      if (d < lim && d < wd) {
        wd = d;
        worst = a;
      }
    }
    return worst;
  }

  function update(dt, ctx) {
    if (!S.ready || !ctx) return;
    S.ctx = ctx;
    if (!ctx.run || ctx.lowPerf) {
      if (S.shown) show(false);
      if (!ctx.run) S.state = "off";
      return;
    }
    /* نشرة السلامة مفتوحة واللعبة متوقفة: لا يبقى الموظف متجمداً في منتصف خطوة.
       يقف منتبهاً (وقفة هادئة) ويلتفت نحو اللاعب، وحركته وحدها تمضي بزمن صغير ثابت. */
    /* ممر عبور إجباري (game.js: crewUnstick): لا يخطّط ولا ينتظر أحداً — الحركة يقودها الحارس،
       ونحن نمشي ونلتفت نحو الوجهة فقط، فلا تتصارع منطقتان على الموضع نفسه. */
    if (S.ghosting) {
      if (!S.shown) return;
      const g = S.goal || (S.path && S.path[S.path.length - 1]);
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
    if (S.task && !S.working) {
      S.taskT = (S.taskT || 0) + dt;
      // ضمان أخير: إن لم يصل خلال 9 ث ينتقل إلى موضع العمل مباشرة
      if (S.taskT > 9 && S.goal && S.state !== "off" && S.state !== "gone") {
        S.x = S.goal.x;
        S.z = S.goal.z;
        S.path = [];
        S.state = "walk";
        arrive(ctx);
      }
    } else if (!S.task) S.taskT = 0;

    if (S.state === "off") {
      if ((S.clock < S.next && !S.task) || ctx.fireActive) return;
      if (!startVisit(ctx)) {
        S.next = S.clock + 3;
        return;
      }
    }
    // إنذار الحريق: يغادر من أقرب باب ويعود بعد انتهائه
    if (ctx.fireActive && S.state !== "gone" && S.after !== "exit") goExit(ctx);
    if (S.state === "gone") {
      if (!ctx.fireActive) {
        S.state = "off";
        S.next = S.clock + 8;
      }
      return;
    }

    const list = agents(ctx);
    const sweeping = S.state === "sweep";

    if (S.state === "enter" || S.state === "walk") stepWalk(dt, ctx, list);
    else if (S.state === "sweep") {
      S.timer -= dt;
      turnTo(S.goal.yaw, dt, 5);
      const t = S.working ? null : threat(list, true);
      if (t) {
        // أحد اقترب من بقعته: إن كانت الرافعة يبتعد فوراً، وإلا ينتقل إلى بقعة أخرى بعيدة
        if (t.kind === "forklift") evade(ctx, t) || goSweep(ctx, t);
        else goSweep(ctx, t);
      } else if (!S.working && maybeWave(ctx, list)) {
        /* بدأ التلويح */
      } else if (S.timer <= 0 && S.working) {
        finishTask();
        goSweep(ctx);
      } else if (S.timer <= 0) {
        S.spotsLeft--;
        if (S.sectors) S.sectors.shift(); // القسم التالي
        if (S.actions.Male_Bend_Over_Pick_Up && Math.random() < 0.45 && !threat(list, false)) {
          S.state = "pick";
          S.timer = S.actions.Male_Bend_Over_Pick_Up.getClip().duration / 1.25 - 0.2;
          parkBroom();
          play("Male_Bend_Over_Pick_Up", 0.4);
          S.actions.Male_Bend_Over_Pick_Up.setEffectiveTimeScale(1.25);
        } else goSweep(ctx);
      } else play("Sweeping", 0.45);
    } else if (S.state === "pick" || S.state === "wave") {
      S.timer -= dt;
      if (S.state === "wave" && ctx.px) turnTo(Math.atan2(ctx.px.x - S.x, ctx.px.z - S.z), dt, 4);
      const t = threat(list, false);
      if (t && t.kind === "forklift") evade(ctx, t);
      else if (S.timer <= 0 || (t && S.state === "wave")) {
        S.park = null;
        if (S.resumeSweep && S.timer > -1 && !t) {
          S.resumeSweep = false;
          S.state = "sweep";
          play("Sweeping", 0.45);
        } else {
          S.resumeSweep = false;
          goSweep(ctx, t || null);
        }
      }
    } else if (S.state === "wait") {
      // ينتظر حتى تبتعد الرافعة ثم يكمل
      play("Idle_3", FADE);
      const fk = list.find((a) => a.kind === "forklift");
      if (fk) turnTo(Math.atan2(fk.x - S.x, fk.z - S.z), dt, 3);
      S.timer -= dt;
      if (!threat(list, false) || S.timer <= 0) goSweep(ctx);
    }

    separate(ctx, list);
    S.mixer.update(dt);
    place(dt);
    poseBroom(dt);
  }

  // يلوّح للاعب إذا اقترب وكان أمامه تقريباً (مرة كل WAVE_EVERY ثانية)
  function maybeWave(ctx, list) {
    if (!S.actions.Big_Wave_Hello || !ctx.px || ctx.driving || S.clock - S.lastWave < WAVE_EVERY) return false;
    const d = Math.hypot(ctx.px.x - S.x, ctx.px.z - S.z);
    if (d > WAVE_R || d < NEAR.player + 0.6) return false;
    S.lastWave = S.clock;
    S.resumeSweep = S.state === "sweep" && S.timer > 2;
    S.state = "wave";
    S.timer = Math.min(3.6, S.actions.Big_Wave_Hello.getClip().duration);
    parkBroom();
    play("Big_Wave_Hello", 0.35);
    return true;
  }

  function stepWalk(dt, ctx, list) {
    const wp = S.path[0];
    if (!wp) return arrive(ctx);
    const dx = wp.x - S.x,
      dz = wp.z - S.z,
      dist = Math.hypot(dx, dz);
    if (dist < 0.12) {
      S.path.shift();
      if (!S.path.length) arrive(ctx);
      return;
    }
    // الرافعة المتحركة قريبة: يبتعد عن طريقها فوراً (ما لم يكن يبتعد أصلاً)
    const t = threat(list, false);
    if (!S.task && t && t.kind === "forklift" && S.after !== "resume" && S.state !== "enter" && S.after !== "exit") {
      if (evade(ctx, t)) return;
    }
    // المهمة المطلوبة منه (تنظيف أو نقل) يمشي إليها مسرعاً، ولا يتلكأ حين يعود أو حين يشتعل حريق
    const speed = WALK_SPEED * S.scale * (S.task ? 2.25 : S.after === "resume" || ctx.fireActive ? 1.5 : 1.12);
    const step = Math.min(dist, speed * dt);
    const nx = S.x + (dx / dist) * step,
      nz = S.z + (dz / dist) * step;
    // فحص أمامه: هل الخطوة القادمة (ومسافة قصيرة بعدها) تُدخله في أحد؟
    const lx = S.x + (dx / dist) * Math.min(dist, 1.1),
      lz = S.z + (dz / dist) * Math.min(dist, 1.1);
    let blocker = null;
    for (const a of list) {
      const now = Math.hypot(S.x - a.x, S.z - a.z),
        ahead = Math.min(Math.hypot(nx - a.x, nz - a.z), Math.hypot(lx - a.x, lz - a.z));
      // يتوقف إن كان سيقترب منه أكثر من الهامش (ولا يتوقف لمن يبتعد عنه أو يقف خلفه)
      if (ahead < R_BODY + a.r + GAP && ahead <= now + 1e-3) {
        blocker = a;
        break;
      }
    }
    const inside = S.state === "enter" || Math.abs(nx) > AREA.maxX; // ممر الباب خارج الشبكة
    if (!blocker && !inside && !staticFree(ctx, nx, nz, R_BODY * 0.8)) blocker = { x: nx, z: nz, kind: "static" };
    // موظف آخر واقف أمامه منذ 5 ث (الفتّان، الموظف المتجول، العامل): يكمل طريقه بجانبه بدل التجمد وجهاً لوجه
    if (blocker && blocker.kind === "staff" && S.blockedT > 3) blocker = null;
    // بلاغ من اللاعب: لا ينتظر أحداً أبداً (يمرّ بجانب الجميع فوراً) كي لا يتأخر التنظيف
    if (blocker && S.task && blocker.kind !== "player") blocker = null;
    // واقف أمامه لاعب لا يتحرك (غالباً عند منطقة التجمع): يدور حوله بعد 3 ث بدل أن يتجمد
    if (blocker && blocker.kind === "player" && S.blockedT > 3) blocker = null;
    // الإخلاء عند إنذار الحريق: اللاعب يقف غالباً عند منطقة التجمع قرب الباب فيحجب الممر؛ لا ينتظره بل يتجاوزه بعد لحظة كي لا يتجمد هناك
    if (blocker && S.after === "exit" && S.blockedT > 1.2) blocker = null;
    if (blocker) {
      S.blockedT += dt;
      play("Idle_3", FADE);
      if (blocker.kind !== "static") turnTo(Math.atan2(blocker.x - S.x, blocker.z - S.z), dt, 3);
      // انتظار قصير ثم يعيد التخطيط حول العائق
      S.replanT -= dt;
      if (S.blockedT > (blocker.moving ? 1.4 : 0.2) && S.replanT <= 0 && S.goal) {
        S.replanT = 0.8;
        const target = S.path[S.path.length - 1];
        if (!planTo(ctx, target.x, target.z, list)) {
          if (S.blockedT > 4) S.after === "sweep" ? goSweep(ctx, blocker) : null;
        }
      }
      // ضمان أخير: لا يبقى واقفاً أكثر من 5 ث — يختار بقعة كنس أخرى، أو إن كان خارجاً/عائداً يتقدم خطوة
      if (S.blockedT > 5) {
        S.blockedT = 0;
        if (S.after === "sweep" || !S.after) goSweep(ctx, blocker);
        else if (blocker.kind !== "player" && blocker.kind !== "forklift") {
          S.x = nx;
          S.z = nz;
        }
      }
      return;
    }
    S.blockedT = 0;
    // مهلة قصوى لأي مشوار: لا يبقى في حالة «walk» إلى الأبد مهما كان السبب
    S.walkT = (S.walkT || 0) + dt;
    if (S.walkT > 14) {
      S.walkT = 0;
      if (window.Janitor && Janitor.bail) Janitor.bail();
      return;
    }
    S.x = nx;
    S.z = nz;
    turnTo(Math.atan2(dx, dz), dt, 6);
    play("Walking", FADE);
    S.actions.Walking.setEffectiveTimeScale(speed / (WALK_SPEED * S.scale));
  }

  function arrive(ctx) {
    S.walkT = 0;
    if (S.state === "enter") {
      S.state = "walk";
      return goSweep(ctx);
    }
    if (S.after === "task" && S.goal) {
      S.state = "sweep";
      S.working = true;
      S.timer = 4.5;
      play("Sweeping", 0.45);
      return;
    }
    if (S.after === "sweep" && S.goal) {
      S.state = "sweep";
      S.timer = SWEEP_T[0] + Math.random() * (SWEEP_T[1] - SWEEP_T[0]);
      play("Sweeping", 0.45);
      return;
    }
    if (S.after === "exit") {
      if (Math.abs(S.x) < OUTSIDE_X - 0.2) {
        const side = S.x < 0 ? -1 : 1;
        S.path = [{ x: side * OUTSIDE_X, z: S.z }];
        return;
      }
      show(false);
      S.state = ctx.fireActive ? "gone" : "off";
      S.next = S.clock + VISIT_EVERY;
      S.after = null;
      return;
    }
    if (S.after === "resume") {
      S.state = "wait";
      S.timer = 6;
      return;
    }
    goSweep(ctx);
  }

  // ضمان أخير: إن دخل أحد في دائرته (اللاعب يدفع الرافعة نحوه مثلاً) يُزاح هو إلى مكان حر
  function separate(ctx, list) {
    if (S.state === "enter" || Math.abs(S.x) > AREA.maxX) return;
    for (const a of list) {
      const dx = S.x - a.x,
        dz = S.z - a.z,
        d = Math.hypot(dx, dz),
        m = R_BODY + a.r;
      if (d >= m) continue;
      const nx = d > 1e-4 ? dx / d : 1,
        nz = d > 1e-4 ? dz / d : 0;
      const tx = a.x + nx * (m + 0.02),
        tz = a.z + nz * (m + 0.02);
      if (staticFree(ctx, tx, tz, R_BODY * 0.8)) {
        S.x = tx;
        S.z = tz;
      }
    }
  }

  function place(dt) {
    S.root.position.set(S.x, 0, S.z);
    S.root.rotation.y = S.yaw;
    S.root.updateMatrixWorld(true);
    let m = 1e9;
    for (let i = 0; i < S.feet.length; i++) m = Math.min(m, S.feet[i].getWorldPosition(V).y - S.root.position.y - S.feetRest[i]);
    const lift = m === 1e9 ? 0 : Math.max(0, m);
    S.lift += (lift - S.lift) * Math.min(1, dt * 12);
    S.root.position.y = -S.lift;
    S.root.updateMatrixWorld(true);
  }

  /* ---------- المكنسة ----------
     في مقطع الكنس تتبع مسارها المسجّل؛ أثناء المشي والوقوف يحملها باليد اليمنى قائمة؛
     أثناء التلويح والالتقاط يسندها على الأرض بجانبه. الانتقال بين الأوضاع ناعم. */
  const HANDLE_GRIP = 0.78; // موضع القبضة على العصا (متر من أسفل الفرشاة)
  function parkBroom() {
    if (!S.root) return;
    const s = S.scale,
      fx = Math.sin(S.yaw),
      fz = Math.cos(S.yaw);
    // على يساره قليلاً للأمام، مائلة نحوه
    const pos = new THREE.Vector3(S.x + fz * 0.75 + fx * 0.25, 0, S.z - fx * 0.75 + fz * 0.25);
    const up = new THREE.Vector3(-fz * 0.14, 1, fx * 0.14).normalize();
    S.park = worldBroom(pos, up, s);
  }
  // مصفوفة عالمية للمكنسة: أصلها أسفل الفرشاة ومحورها Y على العصا
  function worldBroom(pos, up, s) {
    const fx = Math.sin(S.yaw),
      fz = Math.cos(S.yaw);
    const side = new THREE.Vector3(fz, 0, -fx);
    const zAx = new THREE.Vector3().crossVectors(side, up).normalize();
    const xAx = new THREE.Vector3().crossVectors(up, zAx).normalize();
    const m = new THREE.Matrix4().makeBasis(xAx, up, zAx);
    m.scale(new THREE.Vector3(s, s, s));
    m.setPosition(pos);
    return m;
  }
  const _p = new THREE.Vector3(),
    _q = new THREE.Quaternion(),
    _s = new THREE.Vector3(),
    _p2 = new THREE.Vector3(),
    _q2 = new THREE.Quaternion();
  function poseBroom(dt) {
    const b = S.broomBone;
    if (!b || !b.parent || !S.hand) return;
    b.parent.updateMatrixWorld(true);
    const parentInv = tmpM.copy(b.parent.matrixWorld).invert();
    // مقياس العظمة الأم (لتحويل الأمتار إلى وحدات المشهد)
    b.parent.getWorldScale(_s);
    const s = _s.x;
    // 1) باليد: قائمة مائلة قليلاً للأمام، القبضة في كف اليد اليمنى
    const hand = S.hand.getWorldPosition(new THREE.Vector3());
    const fx = Math.sin(S.yaw),
      fz = Math.cos(S.yaw);
    const up = new THREE.Vector3(fx * 0.3, 1, fz * 0.3).normalize();
    const carry = worldBroom(hand.clone().addScaledVector(up, -HANDLE_GRIP * s), up, s);
    // 2) مسنودة أثناء التلويح/الالتقاط
    const wantPark = !!S.park && (S.state === "wave" || S.state === "pick");
    S.parkW += ((wantPark ? 1 : 0) - S.parkW) * Math.min(1, dt * 6);
    const other = new THREE.Matrix4();
    if (S.park && S.parkW > 0.001) {
      carry.decompose(_p, _q, _s);
      S.park.decompose(_p2, _q2, V);
      _p.lerp(_p2, S.parkW);
      _q.slerp(_q2, S.parkW);
      other.compose(_p, _q, _s);
    } else other.copy(carry);
    const local = new THREE.Matrix4().multiplyMatrices(parentInv, other);
    local.decompose(_p, _q, _s);
    // 3) مقطع الكنس: مسار المكنسة المسجّل بوزن المقطع الحالي (يتداخل مع الانتقال الناعم)
    const sw = S.actions.Sweeping,
      w = sw ? sw.getEffectiveWeight() : 0;
    if (S.sweepTrack && w > 0.001) {
      const t = sw.time;
      const P = S.sweepTrack.position && S.sweepTrack.position.evaluate(t);
      const Q = S.sweepTrack.quaternion && S.sweepTrack.quaternion.evaluate(t);
      if (P) _p.lerp(_p2.set(P[0], P[1], P[2]), w);
      if (Q) _q.slerp(_q2.set(Q[0], Q[1], Q[2], Q[3]), w);
      _s.lerp(V.set(1, 1, 1), w);
    }
    b.position.copy(_p);
    b.quaternion.copy(_q);
    b.scale.copy(_s);
    b.updateMatrixWorld(true);
  }

  /* ---------- لـ game.js وباقي الشخصيات ---------- */
  // دوائر صلبة للاعب وللرافعة (لا يدخل فيه أحد)
  function solids() {
    if (!S.shown || S.state === "off" || S.state === "gone") return [];
    return myCircles(S.x, S.z, S.yaw, S.state === "sweep");
  }
  function pos() {
    return S.shown && S.state !== "off" && S.state !== "gone" ? { x: S.x, z: S.z, r: R_BODY } : null;
  }

  function reset() {
    S.state = "off";
    S.path = [];
    S.goal = null;
    S.after = null;
    S.clock = 0;
    S.next = FIRST_VISIT;
    S.lastWave = -1e9;
    S.park = null;
    S.parkW = 0;
    S.resumeSweep = false;
    S.task = null;
    S.working = false;
    show(false);
  }

  window.Janitor = {
    load,
    update,
    reset,
    solids,
    pos,
    task,
    state: S,
    /* مخرج أخير حين يتكرر التعليق: يترك المهمة ويخرج من أقرب باب، ويعود في الزيارة التالية.
       وإن كان عالقاً عند الباب أصلاً (المشكلة المتكررة قرب منطقة التجمع) يختفي فوراً بدل أن
       يقف هناك بقية الوردية — لا شيء يمنع اختفاء موظف خارج المستودع. */
    bail() {
      S.task = null;
      S.spotsLeft = 0;
      S.blockedT = 0;
      const side = S.x < 0 ? -1 : 1;
      const dz = S.ctx ? doorZ(S.ctx) : 6;
      if (Math.abs(S.x) > DOOR_IN - 2.5) {
        show(false);
        S.state = "off";
        S.after = null;
        S.path = [];
        S.goal = null;
        S.next = S.clock + Math.max(12, VISIT_EVERY * 0.5);
        return;
      }
      S.after = "exit";
      S.state = "walk";
      S.goal = { x: side * OUTSIDE_X, z: dz };
      S.path = [{ x: side * DOOR_IN, z: dz }, { x: side * OUTSIDE_X, z: dz }];
    },
    // للاختبار اليدوي من الكونسول: Janitor._visit()
    _visit() {
      S.next = S.clock;
      S.state = "off";
    },
  };
})();
