/* ===== «اكتشف المخالفة» =====
   كل 45–60 ثانية تظهر مخالفة سلامة واحدة داخل المشهد قرب اللاعب، مدمجة في المستودع بلا علامات واضحة:
   تكديس مائل، طرد مقلوب، بقعة زيت، طفاية محجوبة، طرد خطر يسرّب، عائق في ممر المشاة.
   اللاعب ينقر/يلمس المخالفة خلال 20 ثانية: +50 نقطة ورسالة تعليمية. إن فاتته: −20 ونعرض ما كانت.
   النقر في مكان خاطئ لا يُعاقب. شارة أعلى الشاشة تقول إن هناك مخالفة وكم بقي، دون أن تكشف مكانها،
   وبعد منتصف المدة تظهر حلقة خافتة على الأرض كتلميح.

   منفصل عن منطق الفرز: game.js يستدعي Hazards.update(dt) كل إطار (dt = 0 أثناء التجميد) و Hazards.reset() مع كل وردية.
   يقرأ متغيرات اللعبة العامة مثل progress-game.js (S, C, R, px, run, score…). */
(function () {
  "use strict";

  const EVERY = [45, 60]; // ثانية بين المخالفات
  const FIRST = [25, 35]; // أول مخالفة في الوردية
  const LIFE = 20; // مدة بقاء المخالفة
  const HINT_AT = 10; // بعدها تظهر حلقة التلميح
  const REWARD = 50;
  const MISS = 20;
  const T = (ar, en) => I18N.T(ar, en);

  /* ---------- مواد مشتركة ---------- */
  const tex = (w, h, draw) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    draw(c.getContext("2d"), w, h);
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 4;
    return t;
  };
  const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.8, metalness: 0 }, o));
  let MAT = null;
  function mats() {
    if (MAT) return MAT;
    const card = (g, w, h) => {
      g.fillStyle = "#a37a4f";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#c9a676";
      g.fillRect(w * 0.44, 0, w * 0.12, h);
      g.strokeStyle = "rgba(60,35,15,.5)";
      g.lineWidth = 4;
      g.strokeRect(2, 2, w - 4, h - 4);
    };
    // «هذا الاتجاه للأعلى» — الطرد مقلوب فالأسهم تشير للأسفل
    const upside = tex(256, 256, (g, w, h) => {
      card(g, w, h);
      g.save();
      g.translate(w / 2, h / 2);
      g.rotate(Math.PI);
      g.fillStyle = "#1b1b1b";
      for (const dx of [-36, 36]) {
        g.beginPath();
        g.moveTo(dx, -70);
        g.lineTo(dx + 26, -30);
        g.lineTo(dx + 10, -30);
        g.lineTo(dx + 10, 30);
        g.lineTo(dx - 10, 30);
        g.lineTo(dx - 10, -30);
        g.lineTo(dx - 26, -30);
        g.closePath();
        g.fill();
      }
      g.fillRect(-62, 40, 124, 6);
      g.font = "bold 20px sans-serif";
      g.textAlign = "center";
      g.fillText("THIS WAY UP", 0, 76);
      g.restore();
    });
    // ملصق مادة أكّالة (الفئة 8) على طرد تالف
    const dg = tex(256, 256, (g, w, h) => {
      card(g, w, h);
      g.save();
      g.translate(w / 2, h / 2);
      g.rotate(Math.PI / 4);
      g.fillStyle = "#fff";
      g.fillRect(-62, -62, 124, 124);
      g.fillStyle = "#111";
      g.fillRect(-62, 0, 124, 62);
      g.strokeStyle = "#111";
      g.lineWidth = 5;
      g.strokeRect(-56, -56, 112, 112);
      g.restore();
      g.fillStyle = "#fff";
      g.font = "bold 34px sans-serif";
      g.textAlign = "center";
      g.fillText("8", w / 2, h / 2 + 62);
      g.fillStyle = "rgba(40,25,10,.55)"; // انبعاج ورطوبة
      g.beginPath();
      g.ellipse(w * 0.3, h * 0.82, 60, 26, 0.3, 0, Math.PI * 2);
      g.fill();
    });
    // بقعة غير منتظمة (زيت أو تسريب)
    const blot = (rgb) =>
      tex(256, 256, (g, w, h) => {
        for (let i = 0; i < 9; i++) {
          const x = w / 2 + (Math.random() - 0.5) * 120,
            y = h / 2 + (Math.random() - 0.5) * 120,
            r = 30 + Math.random() * 60;
          const gr = g.createRadialGradient(x, y, 0, x, y, r);
          gr.addColorStop(0, "rgba(" + rgb + ",.95)");
          gr.addColorStop(0.7, "rgba(" + rgb + ",.8)");
          gr.addColorStop(1, "rgba(" + rgb + ",0)");
          g.fillStyle = gr;
          g.fillRect(0, 0, w, h);
        }
      });
    const ring = tex(128, 128, (g, w, h) => {
      const gr = g.createRadialGradient(w / 2, h / 2, w * 0.3, w / 2, h / 2, w / 2);
      gr.addColorStop(0, "rgba(255,214,90,0)");
      gr.addColorStop(0.75, "rgba(255,214,90,.9)");
      gr.addColorStop(1, "rgba(255,214,90,0)");
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
    });
    MAT = {
      box: typeof boxMat !== "undefined" ? boxMat : std({ color: 0xa37a4f }),
      upside: std({ map: upside }),
      dg: std({ map: dg }),
      pallet: std({ color: 0x9a7a52, roughness: 0.9 }),
      oil: new THREE.MeshStandardMaterial({ map: blot("22,20,18"), transparent: true, opacity: 0.82, depthWrite: false, roughness: 0.08, metalness: 0.5, polygonOffset: true, polygonOffsetFactor: -4 }),
      leak: new THREE.MeshStandardMaterial({ map: blot("70,58,20"), transparent: true, depthWrite: false, roughness: 0.15, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -4 }),
      can: std({ color: 0x2f6fb0, roughness: 0.4, metalness: 0.6 }),
      ring: new THREE.MeshBasicMaterial({ map: ring, transparent: true, depthWrite: false, opacity: 0, blending: THREE.AdditiveBlending }),
      hit: new THREE.MeshBasicMaterial({ visible: false }),
    };
    return MAT;
  }

  const mesh = (geo, mat, x, y, z, parent) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const BOX = () => new THREE.BoxGeometry(0.66, 0.5, 0.55);
  function palletBase(g) {
    const M = mats();
    [-0.48, 0, 0.48].forEach((o) => mesh(new THREE.BoxGeometry(1.5, 0.12, 0.18), M.pallet, 0, 0.06, o, g));
    mesh(new THREE.BoxGeometry(1.5, 0.05, 1.2), M.pallet, 0, 0.15, 0, g);
  }
  const floorDecal = (mat, w, d, g) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = Math.random() * Math.PI;
    m.position.y = 0.012;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };

  /* ---------- طفايات الحريق: جزء ثابت من المشهد، والمخالفة أن تُحجب ---------- */
  // طفاية حريق على واجهة العمود بين غرفة التجميد و«تبريد» (العمود عند z = -12.6، عرضه 0.9) — في ممر خالٍ وأقرب إلى منصة الحريق الصغير
  const EXT_SPOTS = [{ x: -24, z: -12.6 }];
  let extNode = null; // الطفاية المعلقة (يأخذها اللاعب عند الحريق الصغير)
  let extBuilt = false;
  function buildExtinguishers() {
    if (extBuilt || typeof S === "undefined") return;
    extBuilt = true;
    // جسم الطفاية: أسطوانة بقمة مستديرة (Lathe) بلون أحمر لامع
    const red = std({ color: 0xb3121b, roughness: 0.3, metalness: 0.3, emissive: 0x2a0000, emissiveIntensity: 0.25 });
    const black = std({ color: 0x151515, roughness: 0.55 });
    const steel = std({ color: 0xc9d1d8, roughness: 0.25, metalness: 0.9 });
    const bracketM = std({ color: 0x2a2f36, roughness: 0.5, metalness: 0.6 });
    const prof = [];
    const R0 = 0.17,
      HB = 0.72;
    prof.push(new THREE.Vector2(0, 0), new THREE.Vector2(R0 - 0.02, 0), new THREE.Vector2(R0, 0.03), new THREE.Vector2(R0, HB));
    for (let i = 1; i <= 8; i++) {
      const t = (i / 8) * (Math.PI / 2);
      prof.push(new THREE.Vector2(Math.max(0.045, R0 * Math.cos(t)), HB + R0 * 0.75 * Math.sin(t)));
    }
    const bodyGeo = new THREE.LatheGeometry(prof, 28);
    // ملصق الطفاية: شريط أبيض بنص واضح حول الجسم
    const labelTex = tex(512, 128, (g, w, h) => {
      g.fillStyle = "#f7f7f2";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#c62828";
      g.fillRect(0, 0, w, 14);
      g.fillRect(0, h - 14, w, 14);
      g.fillStyle = "#1a1a1a";
      g.textAlign = "center";
      // سطران في الجهة الأمامية ومثلهما في الخلفية
      [0.25, 0.75].forEach((u) => {
        g.font = "900 34px sans-serif";
        g.fillText("طفاية حريق", w * u, 58);
        g.font = "800 26px sans-serif";
        g.fillText("ABC · 6 kg", w * u, 98);
      });
    });
    const labelMat = std({ map: labelTex, roughness: 0.6 });
    // علامة أرضية «اترك المكان خالياً»: خطوط حمراء وبيضاء مائلة أمام العمود
    // منطقة مخططة واضحة (1.6 × 1.5 م) أمام العمود بإطار أحمر عريض وعبارة «أبقِ خالياً»
    const keepTex = tex(384, 320, (g, w, h) => {
      g.fillStyle = "#f4f4f4";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#c62828";
      for (let x = -h; x < w + h; x += 48) {
        g.beginPath();
        g.moveTo(x, h);
        g.lineTo(x + 24, h);
        g.lineTo(x + 24 + h, 0);
        g.lineTo(x + h, 0);
        g.fill();
      }
      g.strokeStyle = "#b71c1c";
      g.lineWidth = 22;
      g.strokeRect(11, 11, w - 22, h - 22);
      g.fillStyle = "#b71c1c";
      g.fillRect(40, h - 92, w - 80, 58);
      g.fillStyle = "#fff";
      g.font = '900 38px "Cairo","Segoe UI",sans-serif';
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("أبقِ خالياً · KEEP CLEAR", w / 2, h - 62);
    });
    const keepMat = new THREE.MeshStandardMaterial({ map: keepTex, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -3 });
    EXT_SPOTS.forEach((p) => {
      const g = new THREE.Group();
      g.position.set(p.x, 0, p.z + 0.46); // على الواجهة الأمامية للعمود، فوق قاعدته الصفراء
      // حامل جداري مع حزام
      mesh(new THREE.BoxGeometry(0.46, 0.6, 0.04), bracketM, 0, 1.45, 0.02, g);
      mesh(new THREE.BoxGeometry(0.4, 0.06, 0.28), bracketM, 0, 1.14, 0.14, g);
      const ext = new THREE.Group();
      ext.position.set(0, 1.17, 0.25);
      ext.scale.setScalar(1.45); // أكبر ليُرى بوضوح من كاميرا اللعب (طلب المستخدم 30/11: أكبر قليلاً)
      g.add(ext);
      extNode = ext;
      mesh(bodyGeo, red, 0, 0, 0, ext);
      const band = mesh(new THREE.CylinderGeometry(R0 + 0.004, R0 + 0.004, 0.22, 28, 1, true), labelMat, 0, 0.36, 0, ext);
      band.rotation.y = -Math.PI / 2;
      const strap = mesh(new THREE.TorusGeometry(R0 + 0.012, 0.012, 6, 28), bracketM, 0, 0.6, 0, ext);
      strap.rotation.x = Math.PI / 2;
      // الرأس: صمام معدني، مقبض وذراع، ومقياس ضغط أبيض
      const topY = HB + R0 * 0.75;
      mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.1, 14), steel, 0, topY + 0.04, 0, ext);
      const lever = mesh(new THREE.BoxGeometry(0.2, 0.025, 0.05), steel, 0.06, topY + 0.13, 0, ext);
      lever.rotation.z = -0.25;
      mesh(new THREE.BoxGeometry(0.18, 0.025, 0.05), black, 0.05, topY + 0.07, 0, ext);
      const gauge = mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.02, 18), std({ color: 0xffffff, roughness: 0.3 }), -0.02, topY + 0.03, 0.055, ext);
      gauge.rotation.x = Math.PI / 2;
      // الخرطوم الأسود يلتف إلى جانب الجسم وفوهته للأسفل
      const hose = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.03, topY + 0.04, 0),
        new THREE.Vector3(-0.14, topY - 0.02, 0.04),
        new THREE.Vector3(-0.21, topY - 0.25, 0.06),
        new THREE.Vector3(-0.21, 0.35, 0.05),
      ]);
      mesh(new THREE.TubeGeometry(hose, 20, 0.018, 8, false), black, 0, 0, 0, ext);
      mesh(new THREE.CylinderGeometry(0.03, 0.022, 0.09, 10), black, -0.21, 0.3, 0.05, ext);
      // أُزيلت اللافتة التي كانت فوق الطفاية (طلب المستخدم 30/11: لا حاجة لها، والطفاية نفسها أكبر وأوضح)
      // علامة الأرض أمام العمود (المخالفة «طفاية محجوبة» تضع الصناديق فوقها)
      const keep = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.5), keepMat);
      keep.rotation.x = -Math.PI / 2;
      keep.position.set(0, 0.012, 1.2); // من واجهة العمود (z + 0.45) إلى 1.5 م أمامه
      keep.receiveShadow = true;
      g.add(keep);
      S.add(g);
    });
  }


  /* ---------- أنواع المخالفات ---------- */
  const KINDS = {
    stack: {
      fix: "move",
      ar: "تكديس غير مستقر: الصناديق العلوية مائلة وقد تسقط على العاملين. أعد التكديس بشكل مستوٍ.",
      en: "Unstable stack: the top boxes lean and could fall on staff. Restack them level.",
      short: ["تكديس مائل", "Leaning stack"],
      build(g) {
        const M = mats();
        palletBase(g);
        mesh(BOX(), M.box, -0.35, 0.43, -0.28, g);
        mesh(BOX(), M.box, 0.35, 0.43, 0.25, g);
        const a = mesh(BOX(), M.box, -0.1, 0.95, 0, g);
        a.rotation.set(0.05, 0.3, 0.16);
        a.position.x += 0.14;
        const b = mesh(BOX(), M.box, 0.12, 1.44, 0.05, g);
        b.rotation.set(-0.06, -0.25, 0.3);
        b.position.x += 0.32;
        return 1.7;
      },
    },
    upside: {
      fix: "move",
      ar: "طرد مقلوب: أسهم «هذا الاتجاه للأعلى» تشير للأسفل. يجب أن تبقى الأسهم متجهة للأعلى دائماً.",
      en: "Upside-down parcel: the 'This Way Up' arrows point down. They must always point up.",
      short: ["طرد مقلوب", "Upside-down parcel"],
      build(g) {
        const M = mats();
        palletBase(g);
        mesh(BOX(), M.box, 0.36, 0.43, -0.28, g);
        const s = 1.25;
        const m = mesh(new THREE.BoxGeometry(0.66 * s, 0.6 * s, 0.55 * s), [M.box, M.box, M.box, M.box, M.upside, M.box], -0.28, 0.18 + 0.3 * s, 0.1, g);
        m.rotation.y = 0.12;
        return 1.4;
      },
    },
    spill: {
      fix: "clean",
      ar: "بقعة زيت بلا لافتة تحذير: خطر انزلاق للمشاة والرافعة. اعزل المكان ونظّفه فوراً.",
      en: "Oil spill with no warning sign: slip hazard for people and the forklift. Isolate and clean it now.",
      short: ["بقعة زيت", "Oil spill"],
      lane: "fork",
      build(g) {
        const M = mats();
        floorDecal(M.oil, 2.6, 2.0, g);
        const can = mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.36, 14), M.can, 0.9, 0.13, -0.5, g);
        can.rotation.z = Math.PI / 2;
        can.rotation.y = 0.6;
        return 1.4;
      },
    },
    leak: {
      fix: "clean",
      ar: "طرد خطر تالف يسرّب (الفئة 8 أكّالة): لا تلمسه. اعزل المكان وأبلغ المشرف واتبع إجراءات الانسكاب.",
      en: "Damaged dangerous-goods parcel leaking (Class 8 corrosive): don't touch it. Isolate the area, report it and follow spill procedure.",
      short: ["طرد خطر يسرّب", "Leaking DG parcel"],
      build(g) {
        const M = mats();
        floorDecal(M.leak, 1.6, 1.3, g).position.x = 0.35;
        const m = mesh(new THREE.BoxGeometry(0.6, 0.5, 0.55), [M.box, M.box, M.box, M.box, M.dg, M.box], 0, 0.21, 0, g);
        m.scale.y = 0.84;
        m.rotation.set(0.04, 0.4, -0.07);
        return 1.1;
      },
    },
    walkway: {
      fix: "move",
      ar: "عائق في ممر المشاة: الممر المخطط يجب أن يبقى خالياً دائماً حتى لا يضطر العاملون للسير في مسار الرافعة.",
      en: "Pedestrian walkway blocked: the marked walkway must stay clear so staff never step into the forklift route.",
      short: ["عائق في ممر المشاة", "Blocked walkway"],
      lane: "zebra",
      build(g) {
        const M = mats();
        palletBase(g);
        for (let i = 0; i < 4; i++) mesh(BOX(), M.box, (i % 2 - 0.5) * 0.7, 0.43 + Math.floor(i / 2) * 0.5, i % 2 ? 0.25 : -0.25, g);
        return 1.6;
      },
    },
    ext: {
      fix: "move",
      ar: "طفاية حريق محجوبة بالصناديق: يجب أن يبقى الوصول إلى معدات الإطفاء حراً دائماً.",
      en: "Fire extinguisher blocked by boxes: access to firefighting equipment must always stay clear.",
      short: ["طفاية محجوبة", "Blocked extinguisher"],
      lane: "ext",
      build(g) {
        const M = mats();
        palletBase(g);
        mesh(BOX(), M.box, -0.35, 0.43, 0, g);
        mesh(BOX(), M.box, 0.35, 0.43, 0, g);
        mesh(BOX(), M.box, 0, 0.93, 0.02, g).rotation.y = 0.1;
        return 1.3;
      },
    },
  };
  const ORDER = Object.keys(KINDS);

  /* ---------- الحالة ---------- */
  const H = { cur: null, next: 0, clock: 0, found: 0, missed: 0, inspSeen: 0, last: null, chip: null };
  const rnd = (a, b) => a + Math.random() * (b - a);

  const busy = () =>
    !run ||
    (typeof fire !== "undefined" && fire.active) ||
    (typeof introHold !== "undefined" && introHold) ||
    (typeof caoQ !== "undefined" && caoQ.active) ||
    (typeof frzP !== "undefined" && frzP.active) ||
    (typeof cardP !== "undefined" && cardP.active) ||
    (typeof uldP !== "undefined" && uldP.active) ||
    (typeof STUDY !== "undefined" && STUDY.on) ||
    (typeof demo !== "undefined" && (demo.insp || demo.truck)) ||
    !!(window.SmallFire && (SmallFire.active || SmallFire.holding()));

  // مكان ظاهر قرب اللاعب، بعيد عنه قليلاً وعن الرافعة
  function spotFor(kind) {
    const K = KINDS[kind];
    if (K.lane === "ext") {
      if (window.ExtClear) return null; // درس «ممر الطفاية المسدود» في ext-clear.js يحل محل هذه المخالفة: لا صناديق أخرى فوق المنطقة المخططة
      const s = EXT_SPOTS.filter((p) => Math.abs(p.x - px.x) < 12);
      if (!s.length) return null;
      const p = s[Math.floor(Math.random() * s.length)];
      return { x: p.x, z: p.z + 1.45, ry: 0 }; // أمام الطفاية في الفراغ بين المنطقتين
    }
    for (let tries = 0; tries < 24; tries++) {
      const x = Math.max(-28, Math.min(28, px.x + rnd(-11, 11)));
      const z = K.lane === "zebra" ? rnd(1.9, 3.1) : K.lane === "fork" ? rnd(5.4, 6.4) : rnd(-3.4, 5.6);
      if (Math.hypot(x - px.x, z - px.z) < 4) continue;
      if (z - px.z > 3.4 || px.z - z > 7) continue; // داخل الكادر: الكاميرا خلف اللاعب وتنظر إلى الأمام
      if (typeof fk !== "undefined" && Math.hypot(x - fk.position.x, z - fk.position.z) < 4.5) continue;
      if (Math.abs(x - (typeof gameRules !== "undefined" ? gameRules.fodZoneX : -3.1)) < 2.2 && z < -2) continue; // صندوق FOD
      if (x < -24 && z < 6) continue; // حاوية ULD والطرود عند الجدار الأيسر
      if (window.SmallFireRules && Math.hypot(x - SmallFireRules.RULES.POS.x, z - SmallFireRules.RULES.POS.z) < 2.4) continue; // منصة الكرتون عند غرفة التجميد
      if (x > 26) continue; // رصيف الرافعة
      return { x, z, ry: rnd(-0.5, 0.5) };
    }
    return null;
  }

  function spawn() {
    const pool = ORDER.filter((k) => k !== H.last);
    for (let i = 0; i < pool.length; i++) {
      const kind = pool[Math.floor(Math.random() * pool.length)];
      const p = spotFor(kind);
      if (!p) continue;
      const g = new THREE.Group();
      g.position.set(p.x, 0, p.z);
      g.rotation.y = p.ry;
      const r = KINDS[kind].build(g);
      // منطقة نقر أوسع من المجسّم: نقرة قريبة تكفي على الهاتف
      const hit = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 2.4, 12), mats().hit);
      hit.position.y = 1.0;
      g.add(hit);
      const ring = new THREE.Mesh(new THREE.PlaneGeometry(r * 2.6, r * 2.6), mats().ring.clone());
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.02;
      g.add(ring);
      S.add(g);
      H.cur = { kind, g, hit, ring, t: 0 };
      H.last = kind;
      chip(true);
      return true;
    }
    return false;
  }

  function clear() {
    if (!H.cur) return;
    if (H.cur.g.parent) H.cur.g.parent.remove(H.cur.g);
    H.cur.g.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o === H.cur.ring) o.material.dispose();
    });
    H.cur = null;
    chip(false);
  }

  function chip(on) {
    if (!H.chip) {
      H.chip = document.createElement("div");
      H.chip.id = "hazard-chip";
      H.chip.className = "mf-card";
      H.chip.setAttribute("role", "status");
      if (window.MsgFeed && MsgFeed.pin) MsgFeed.pin(H.chip);
      else {
        const hud = document.getElementById("hud");
        if (!hud) return;
        hud.appendChild(H.chip);
      }
    }
    H.chip.classList.toggle("on", on);
  }
  function chipText(left) {
    if (!H.chip) return;
    const c = H.cur;
    if (c && c.handled) {
      H.chip.innerHTML = c.fix === "clean" ? "🧹 " + T("بلّغت عامل النظافة — في الطريق", "Janitor called — on the way") : "🚜 " + T("بلّغت العامل — في الطريق لنقلها", "Worker called — on the way to move it");
      return;
    }
    H.chip.innerHTML = "⚠️ " + T("مخالفة سلامة قريبة منك — اضغط ✋ للإبلاغ", "Safety violation nearby — press ✋ to report") + " <b>" + Math.ceil(left) + T(" ث", "s") + "</b>";
  }

  /* بلّغ اللاعب: يُحسب إنجازاً فوراً، ثم يُرسَل من يعالجها: عامل النظافة للتنظيف (زيت، تسرّب) أو عامل الشحن لنقل المنصة إلى مكانها */
  function report() {
    const c = H.cur;
    if (!c || c.handled) return;
    const k = KINDS[c.kind];
    score += REWARD;
    H.found++;
    snd("ship");
    spawnFloatTag("+" + REWARD + " ⚠️", "#ffd54a", "big");
    toast("✅ " + T(k.ar, k.en), "#ffd54a", 4200);
    if (typeof hud === "function") hud();
    c.handled = true;
    c.fix = k.fix;
    c.hT = 0;
    c.hit.visible = false;
    c.ring.visible = false;
  }
  const done = () => {
    if (!H.cur) return;
    clear();
    schedule();
  };
  function dispatch(dt) {
    const c = H.cur;
    c.hT += dt;
    if (!c.sent && (c.hT > 0.6 || c.sentTry)) {
      c.sentTry = (c.sentTry || 0) + 1;
      const p = c.g.position;
      const spot = { x: p.x, z: p.z, g: c.g, kind: c.kind };
      c.sent = c.fix === "clean" ? !!(window.Janitor && Janitor.task && Janitor.task(spot, done)) : !!(window.ExtClear && ExtClear.moveHazard && ExtClear.moveHazard(spot, done));
      if (c.sent) c.sentAt = c.hT;
      else c.hT = Math.max(c.hT, 0.6) - 0.6 + 0.0; // يعيد المحاولة كل 0.6 ث
    }
    // لا يتوفر العامل (مشغول أو غير محمَّل) أو طال الأمر: تُعالَج المخالفة تلقائياً كي لا تبقى معلّقة
    if ((!c.sent && c.hT > 14) || (c.sent && c.hT - c.sentAt > 70)) done();
  }

  function miss() {
    const k = KINDS[H.cur.kind];
    const lost = Math.min(score, MISS);
    score -= lost;
    H.missed++;
    if (typeof logMistake === "function") logMistake({ k: "hazard", kind: H.cur.kind, pts: lost });
    snd("error");
    if (lost) spawnFloatTag("−" + lost + " ⚠️", "#ff5252");
    toast("⏱ " + T("فاتتك مخالفة: ", "Missed violation: ") + T(k.short[0], k.short[1]) + " — " + T(k.ar, k.en), "#ff8a65", 4600);
    if (typeof hud === "function") hud();
    clear();
    schedule();
  }

  /* من يمر قرب المخالفة الحالية؟ (الموظف المتجول والمفتش يتوقفان ويهزّان رأسيهما) */
  function near(x, z, r) {
    if (!H.cur) return null;
    const p = H.cur.g.position;
    return Math.hypot(p.x - x, p.z - z) <= r ? H.cur : null;
  }
  /* المفتش صادف مخالفة لم يُبلَّغ عنها: الأولى في الوردية تنبيه، ومن الثانية خصم INSP_FINE */
  const INSP_FINE = 20;
  function inspectorSaw() {
    if (!H.cur || H.cur.insp) return null;
    H.cur.insp = true;
    H.inspSeen++;
    const k = KINDS[H.cur.kind];
    if (H.inspSeen < 2) {
      snd("warn");
      toast("🦺 " + T("المفتش لاحظ مخالفة: ", "The inspector spotted a violation: ") + T(k.short[0], k.short[1]) + T(" — المرة القادمة خصم " + INSP_FINE, " — next time it costs " + INSP_FINE), "#ffb74d", 4200);
      return "warn";
    }
    const lost = Math.min(score, INSP_FINE);
    score -= lost;
    snd("error");
    if (lost) spawnFloatTag("−" + lost + " 🦺", "#ff5252");
    toast("🦺 " + T("غرامة المفتش: ", "Inspector fine: ") + T(k.short[0], k.short[1]) + (lost ? " −" + lost : ""), "#ff5252", 4200);
    if (typeof logMistake === "function") logMistake({ k: "hazard-insp", kind: H.cur.kind, pts: lost });
    if (typeof hud === "function") hud();
    return "fine";
  }

  function schedule() {
    H.next = H.clock + rnd(EVERY[0], EVERY[1]);
  }

  /* نقرة/لمسة على المخالفة: تُفحص قبل نقرة الالتقاط في game.js (مرحلة الالتقاط) فلا يلتقط اللاعب صندوقاً بالخطأ */
  const ray = new THREE.Raycaster(),
    ndc = new THREE.Vector2();
  function onPointer(e) {
    if (!H.cur || busy() || e.target !== R.domElement) return;
    const r = R.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, C);
    if (!ray.intersectObject(H.cur.hit, false).length) return;
    e.stopPropagation();
    e.preventDefault();
    report();
  }
  window.addEventListener("pointerdown", onPointer, true);

  function update(dt) {
    if (typeof S === "undefined") return;
    buildExtinguishers();
    if (!run) {
      if (H.cur) clear();
      return;
    }
    if (dt <= 0) return;
    H.clock += dt;
    if (H.cur) {
      // الحريق يُخلي المستودع: نلغي المخالفة الحالية بلا خصم
      if (typeof fire !== "undefined" && fire.active) {
        clear();
        schedule();
        return;
      }
      if (H.cur.handled) {
        chipText(0);
        dispatch(dt);
        return;
      }
      H.cur.t += dt;
      const left = LIFE - H.cur.t;
      chipText(left);
      if (H.cur.t > HINT_AT) H.cur.ring.material.opacity = 0.18 + 0.14 * Math.sin(H.clock * 4);
      if (left <= 0) miss();
      return;
    }
    if (H.clock >= H.next && !busy()) {
      if (!spawn()) H.next = H.clock + 3;
    }
  }

  function reset() {
    clear();
    H.clock = 0;
    H.found = 0;
    H.missed = 0;
    H.inspSeen = 0;
    H.last = null;
    H.next = rnd(FIRST[0], FIRST[1]);
  }
  reset();

  /* زر «إمساك» قرب المخالفة = إبلاغ العمال (يُستدعى من act() في game.js قبل التقاط الطرود) */
  function act() {
    if (!H.cur || H.cur.handled || busy() || typeof px === "undefined") return false;
    if (typeof held !== "undefined" && held) return false;
    const p = H.cur.g.position;
    if (Math.hypot(p.x - px.x, p.z - px.z) > 3.2) return false;
    report();
    return true;
  }

  window.Hazards = {
    act,
    update,
    reset,
    near,
    inspectorSaw,
    kinds: KINDS,
    extinguisher: () => extNode,
    // نقطة الوقوف أمام العمود لأخذ الطفاية أو إعادتها
    extSpot: () => ({ x: EXT_SPOTS[0].x, z: EXT_SPOTS[0].z + 1.2 }),
    state: H,
    get active() {
      return H.cur;
    },
    // للاختبار اليدوي: Hazards._spawn('leak')
    _spawn(kind) {
      clear();
      H.last = null;
      const o = ORDER.slice();
      if (kind) ORDER.splice(0, ORDER.length, kind);
      const ok = spawn();
      ORDER.splice(0, ORDER.length, ...o);
      return ok;
    },
  };
})();
