/* ===== لمسات الحيوية: صوت الضغط · طائرة تمر فوق المستودع · نهار وليل =====
   ثلاث طبقات جوّ لا تمس منطق اللعبة ولا النقاط:

   ١) صوت يتغير مع الضغط: طبقة فوق صوت المستودع (تمر عبر ambNode.master فيضبطها زر «صوت المستودع»).
      كلما زادت الطرود على الحزام أو جاءت موجة/ذروة/حمى: قعقعة الحزام أسرع وأعلى، وهدير أثقل،
      وصفير رجوع الرافعات يتكرر.
   ٢) طائرة تمر فوق السقف كل 70–110 ثانية: هدير محرك يقترب ثم يبتعد، وظلها يعبر أرضية المستودع
      ويخفت ضوء النوافذ لحظة مرورها، مع اهتزاز خفيف. ليلاً: أضواء الهبوط بدل الظل.
   ٣) نهار وليل: ألوان الإضاءة تتدرج خلال الوردية من نهار إلى غروب ثم ليل، والمصابيح الداخلية الدافئة
      تبقى فتصير مناطق الفرز بقعاً مضيئة. نغيّر الألوان فقط (لا الشدة) فلا نتعارض مع حدث انقطاع الكهرباء.

   game.js يستدعي Ambience.update(dt) كل إطار (dt = 0 أثناء التجميد) و Ambience.reset() مع كل وردية. */
(function () {
  "use strict";

  /* ================= ٣) نهار وليل ================= */
  // [ثانية من بداية الوردية, اسم, مضاعفات الألوان]
  // sun: ضوء النوافذ · sky/ground: الضوء المحيط · fill: المصابيح الدافئة · bg: الخلفية والضباب
  const PHASES = [
    { t: 0, sun: [1, 1, 1], sky: [1, 1, 1], ground: [1, 1, 1], fill: [1, 1, 1], bg: [1, 1, 1] },
    { t: 80, sun: [1, 0.98, 0.95], sky: [1, 1, 1], ground: [1, 1, 1], fill: [1, 1, 1], bg: [1, 1, 1] },
    { t: 130, sun: [1.12, 0.82, 0.55], sky: [1.02, 0.9, 0.8], ground: [1.05, 0.95, 0.9], fill: [1.1, 1.02, 0.95], bg: [1.25, 0.95, 0.8] },
    { t: 180, sun: [0.75, 0.45, 0.42], sky: [0.7, 0.62, 0.8], ground: [0.85, 0.78, 0.8], fill: [1.3, 1.15, 1], bg: [0.8, 0.6, 0.75] },
    { t: 230, sun: [0.32, 0.4, 0.62], sky: [0.45, 0.52, 0.78], ground: [0.7, 0.68, 0.75], fill: [1.45, 1.25, 1.05], bg: [0.42, 0.48, 0.7] },
  ];
  const L = { base: null, clock: 0, night: 0, dip: 0, cover: null, coverSet: false };
  /* نمط الغلاف (نهار/ليل): قبل بدء الوردية تنجرف ساعة الإضاءة نحو هدف الغلاف (0 نهار، 230 ليل)
     فيمرّ المشهد بالغروب بدل القفز. Ambience.reset() عند بدء الوردية يعيد الساعة إلى 0 كالمعتاد. */
  const COVER_T = { day: 0, night: 230 };
  try {
    L.cover = document.documentElement.dataset.cover === "day" ? COVER_T.day : COVER_T.night;
  } catch (e) {
    L.cover = COVER_T.night;
  }
  const onCover = () =>
    typeof run !== "undefined" && !run && !(document.body && document.body.classList.contains("ingame"));
  function captureBase() {
    if (L.base || typeof sun === "undefined") return !!L.base;
    L.base = {
      sun: sun.color.clone(),
      sky: hemiLight.color.clone(),
      ground: hemiLight.groundColor.clone(),
      fill: fill.color.clone(),
      bg: S.background && S.background.isColor ? S.background.clone() : null,
      fog: S.fog ? S.fog.color.clone() : null,
    };
    return true;
  }
  const lerp = (a, b, k) => a + (b - a) * k;
  function phaseAt(t) {
    let i = 0;
    while (i < PHASES.length - 1 && t >= PHASES[i + 1].t) i++;
    const a = PHASES[i],
      b = PHASES[Math.min(i + 1, PHASES.length - 1)];
    const k = b === a ? 0 : Math.min(1, (t - a.t) / (b.t - a.t));
    const k2 = k * k * (3 - 2 * k);
    const mix = (n) => a[n].map((v, j) => lerp(v, b[n][j], k2));
    return { sun: mix("sun"), sky: mix("sky"), ground: mix("ground"), fill: mix("fill"), bg: mix("bg") };
  }
  const tint = (out, base, m, extra) => out.setRGB(base.r * m[0] * extra, base.g * m[1] * extra, base.b * m[2] * extra);
  function applyLight() {
    const p = phaseAt(L.clock),
      B = L.base;
    // مرور الطائرة: ضوء النوافذ يخفت لحظة
    const dip = 1 - 0.45 * L.dip;
    tint(sun.color, B.sun, p.sun, dip);
    tint(hemiLight.color, B.sky, p.sky, 1 - 0.15 * L.dip);
    tint(hemiLight.groundColor, B.ground, p.ground, 1);
    tint(fill.color, B.fill, p.fill, 1);
    if (B.bg) tint(S.background, B.bg, p.bg, 1);
    if (B.fog) tint(S.fog.color, B.fog, p.bg, 1);
    L.night = Math.max(0, Math.min(1, (L.clock - 160) / 70));
  }

  /* ================= ١) صوت الضغط ================= */
  const A = { built: false, rattleG: null, rattleLfo: null, rumbleG: null, rumbleF: null, beepT: 6, p: 0 };
  function noiseBuf(sec) {
    const len = Math.floor(actx.sampleRate * sec),
      buf = actx.createBuffer(1, len, actx.sampleRate),
      d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }
  function buildAudio() {
    if (A.built || typeof actx === "undefined" || !actx || !ambNode) return;
    A.built = true;
    const out = ambNode.master;
    // قعقعة الحزام: ضجيج حاد بنبض سريع
    const src = actx.createBufferSource();
    src.buffer = noiseBuf(2);
    src.loop = true;
    const bp = actx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 1500;
    bp.Q.value = 2.2;
    const am = actx.createGain();
    am.gain.value = 0.5;
    const lfo = actx.createOscillator();
    lfo.type = "square";
    lfo.frequency.value = 3;
    const lfoG = actx.createGain();
    lfoG.gain.value = 0.5;
    lfo.connect(lfoG);
    lfoG.connect(am.gain);
    A.rattleG = actx.createGain();
    A.rattleG.gain.value = 0;
    src.connect(bp);
    bp.connect(am);
    am.connect(A.rattleG);
    A.rattleG.connect(out);
    src.start();
    lfo.start();
    A.rattleLfo = lfo;
    // هدير الماكينات الثقيل
    const osc = actx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.value = 52;
    A.rumbleF = actx.createBiquadFilter();
    A.rumbleF.type = "lowpass";
    A.rumbleF.frequency.value = 120;
    A.rumbleG = actx.createGain();
    A.rumbleG.gain.value = 0;
    osc.connect(A.rumbleF);
    A.rumbleF.connect(A.rumbleG);
    A.rumbleG.connect(out);
    osc.start();
    ambNode.nodes.push(src, lfo, osc);
  }
  // صفير رجوع رافعة بعيدة
  function beep() {
    const at = actx.currentTime;
    for (let i = 0; i < 3; i++) {
      const o = actx.createOscillator(),
        g = actx.createGain();
      o.type = "sine";
      o.frequency.value = 1080;
      const s = at + i * 0.5;
      g.gain.setValueAtTime(0, s);
      g.gain.linearRampToValueAtTime(0.09, s + 0.02);
      g.gain.setValueAtTime(0.09, s + 0.22);
      g.gain.linearRampToValueAtTime(0, s + 0.26);
      o.connect(g);
      g.connect(ambNode.master);
      o.start(s);
      o.stop(s + 0.3);
      o.onended = () => {
        o.disconnect();
        g.disconnect();
      };
    }
  }
  // مقياس الضغط 0..1 من حالة اللعبة الحالية
  function pressure() {
    let p = 0;
    if (typeof items !== "undefined") p += Math.min(1, items.filter((i) => i.st === "belt").length / 10) * 0.45;
    if (typeof rushN !== "undefined" && rushN > 0) p += 0.2;
    const st = document.getElementById("stage");
    if (st && st.classList.contains("peak")) p += 0.35;
    if (typeof feverT !== "undefined" && feverT > 0) p += 0.15;
    if (typeof OVL === "function" && OVL()) p += 0.15;
    return Math.min(1, p);
  }
  function updateAudio(dt) {
    buildAudio();
    if (!A.built || actx.state !== "running") return;
    const target = run ? pressure() : 0;
    A.p += (target - A.p) * Math.min(1, dt * 1.2);
    const t = actx.currentTime;
    A.rattleG.gain.setTargetAtTime(0.02 + 0.16 * A.p, t, 0.3);
    A.rattleLfo.frequency.setTargetAtTime(2.5 + 5 * A.p, t, 0.5);
    A.rumbleG.gain.setTargetAtTime(0.012 + 0.05 * A.p, t, 0.4);
    A.rumbleF.frequency.setTargetAtTime(110 + 90 * A.p, t, 0.5);
    // التسجيل الحقيقي للمستودع يعلو قليلاً مع الضغط فيتحرك مع الطبقات المركّبة لا ضدها
    if (ambNode.rec) ambNode.rec.gain.setTargetAtTime(ambNode.recBase * (1 + 0.3 * A.p), t, 0.8);
    if (run && A.p > 0.45 && ambEnabled) {
      A.beepT -= dt * (0.6 + A.p);
      if (A.beepT <= 0) {
        A.beepT = 5 + Math.random() * 5;
        beep();
      }
    }
  }

  /* ================= ٢) طائرة تمر فوق السقف ================= */
  const P = { next: 40, t: -1, dur: 9, mesh: null, glow: null, dir: 1, x0: 0 };
  function planeTex(soft) {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 512;
    const g = c.getContext("2d");
    g.filter = "blur(" + (soft ? 22 : 10) + "px)";
    g.fillStyle = "#fff";
    g.translate(256, 256);
    if (soft) {
      // أضواء الهبوط: ثلاث نقاط مضيئة عريضة
      [[-150, 30], [150, 30], [0, -170]].forEach(([x, y]) => {
        g.beginPath();
        g.arc(x, y, 46, 0, Math.PI * 2);
        g.fill();
      });
    } else {
      g.beginPath(); // جسم الطائرة
      g.ellipse(0, 0, 30, 210, 0, 0, Math.PI * 2);
      g.fill();
      g.beginPath(); // الجناحان
      g.moveTo(-18, -40);
      g.lineTo(-230, 70);
      g.lineTo(-230, 100);
      g.lineTo(-18, 40);
      g.lineTo(18, 40);
      g.lineTo(230, 100);
      g.lineTo(230, 70);
      g.lineTo(18, -40);
      g.fill();
      g.beginPath(); // الذيل
      g.moveTo(-10, 150);
      g.lineTo(-85, 205);
      g.lineTo(-85, 222);
      g.lineTo(10, 195);
      g.lineTo(85, 222);
      g.lineTo(85, 205);
      g.lineTo(10, 150);
      g.fill();
    }
    const t = new THREE.CanvasTexture(c);
    return t;
  }
  function buildPlane() {
    if (P.mesh || typeof S === "undefined") return;
    const geo = new THREE.PlaneGeometry(13, 13); // طائرة تقلع من مدرج قريب: ظل بحجم معقول لا يغطي الشاشة
    P.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: planeTex(false), transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6 }));
    P.glow = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xfff1cc, alphaMap: planeTex(true), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    [P.mesh, P.glow].forEach((m) => {
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.03;
      m.visible = false;
      m.renderOrder = 2;
      S.add(m);
    });
  }
  // هدير المحرك: ضجيج منخفض يقترب ثم يبتعد مع انزلاق خفيف في الطبقة (دوبلر)
  function roar(sec) {
    if (typeof actx === "undefined" || !actx || !ambNode || actx.state !== "running") return;
    const at = actx.currentTime;
    const src = actx.createBufferSource();
    src.buffer = noiseBuf(2);
    src.loop = true;
    const lp = actx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(260, at);
    lp.frequency.linearRampToValueAtTime(900, at + sec * 0.5);
    lp.frequency.linearRampToValueAtTime(180, at + sec);
    const whine = actx.createOscillator();
    whine.type = "sawtooth";
    whine.frequency.setValueAtTime(640, at);
    whine.frequency.linearRampToValueAtTime(520, at + sec);
    const wg = actx.createGain();
    wg.gain.value = 0.05;
    const g = actx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(0.9, at + sec * 0.5);
    g.gain.linearRampToValueAtTime(0, at + sec);
    src.connect(lp);
    whine.connect(wg);
    wg.connect(lp);
    lp.connect(g);
    g.connect(ambNode.master);
    src.start(at);
    whine.start(at);
    src.stop(at + sec + 0.05);
    whine.stop(at + sec + 0.05);
    src.onended = () => {
      src.disconnect();
      whine.disconnect();
      wg.disconnect();
      lp.disconnect();
      g.disconnect();
    };
  }
  const planeBusy = () =>
    (typeof fire !== "undefined" && fire.active) ||
    (typeof introHold !== "undefined" && introHold) ||
    (typeof caoQ !== "undefined" && caoQ.active);
  function startPlane() {
    buildPlane();
    P.t = 0;
    P.dir = Math.random() < 0.5 ? 1 : -1;
    P.x0 = (typeof px !== "undefined" ? px.x : 0) + (Math.random() - 0.5) * 16;
    roar(P.dur);
  }
  function updatePlane(dt) {
    if (P.t < 0) {
      if (run && L.clock >= P.next && !planeBusy()) startPlane();
      L.dip += (0 - L.dip) * Math.min(1, dt * 3);
      return;
    }
    P.t += dt;
    // الظل يعبر في منتصف الهدير تقريباً (٣٫٢ ثوانٍ فوق المستودع)
    const pass = (P.t - P.dur * 0.5 + 1.6) / 3.2;
    const on = pass > 0 && pass < 1;
    const z = 24 - pass * 48; // من أمام الكاميرا نحو الجدار الخلفي
    const night = L.night;
    [P.mesh, P.glow].forEach((m) => {
      m.visible = on;
      m.position.set(P.x0 + P.dir * (pass - 0.5) * 18, 0.03, z);
      m.rotation.z = -P.dir * 0.22; // مقدمة الطائرة في اتجاه حركة الظل
    });
    const fade = on ? Math.sin(pass * Math.PI) : 0;
    P.mesh.material.opacity = 0.62 * fade * (1 - night);
    P.glow.material.opacity = 0.55 * fade * night;
    const want = on ? fade * (1 - night) : 0;
    L.dip += (want - L.dip) * Math.min(1, dt * 6);
    if (on && pass > 0.35 && pass < 0.4 && typeof addShake === "function") addShake(0.03);
    if (P.t >= P.dur) {
      P.t = -1;
      P.mesh.visible = P.glow.visible = false;
      P.next = L.clock + 70 + Math.random() * 40;
    }
  }

  /* ================= الواجهة ================= */
  function update(dt) {
    if (!captureBase()) return;
    if (run && dt > 0) L.clock += dt;
    else if (L.cover !== null && onCover()) {
      // أول إطار: نبدأ من نمط الغلاف مباشرة · بعده: انتقال ناعم (~3 ث) عند التبديل
      if (!L.coverSet) {
        L.clock = L.cover;
        L.coverSet = true;
      } else if (dt > 0) L.clock += (L.cover - L.clock) * Math.min(1, dt * 1.1);
    }
    updatePlane(dt);
    applyLight();
    updateAudio(dt);
  }
  function reset() {
    L.clock = 0;
    L.dip = 0;
    P.t = -1;
    P.next = 35 + Math.random() * 20;
    if (P.mesh) P.mesh.visible = P.glow.visible = false;
    if (L.base) applyLight();
  }

  window.Ambience = {
    update,
    reset,
    pressure,
    state: { L, A, P },
    // نمط الغلاف: "day" | "night" — يغيّر إضاءة المشهد خلف الغلاف فقط (لا الوردية)
    cover(mode) {
      L.cover = mode === "day" ? COVER_T.day : COVER_T.night;
    },
    // للاختبار اليدوي: Ambience._at(200) يقفز إلى ساعة الوردية · Ambience._plane() يُمرّ طائرة الآن
    _at(t) {
      L.clock = t;
    },
    _plane: startPlane,
  };
})();
