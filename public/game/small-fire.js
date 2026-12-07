/* حريق صغير في أقصى يسار المستودع: تشتعل منصة كرتون موجودة أصلاً عند ركن غرفة التجميد.
   على اللاعب أن يأخذ الطفاية من عمودها (+20) ثم يطفئ النار (+50) ويعيد الطفاية.
   إن مرت 25 ثانية دون أن يأخذها، أو 40 ثانية دون أن يطفئها، يأتي الموظف المتجول ويطفئها (−50).
   وقت الوردية متوقف من اشتعال النار حتى يعيد اللاعب الطفاية إلى عمودها (clockFrozen).

   القواعد البحتة في SmallFireRules (قابلة للاختبار بلا مشهد)، والعرض والتفاعل في الأسفل.
   يعتمد على متغيرات game.js المشتركة: S, px, rig, run, score, held, fire, toast, hud, snd ... */
(function () {
  "use strict";

  const RULES = {
    POS: { x: -32, z: -3 }, // منصة الطرود الملفوفة يسار غرفة التجميد (موجودة من بداية الوردية)
    FLAME_Y: 0.75, // قاعدة اللهب فوق الكرتون
    STAND: { x: -29.5, z: -2.9 }, // مكان رش الموظف (بين المنصة وغرفة التجميد)
    VIA: [{ x: -27.2, z: 4.8 }, { x: -27.2, z: -1.6 }], // طريقه من باب الدخول متجنباً محطة ULD
    TAKE_PTS: 20, // حمل الطفاية
    PUT_OUT_PTS: 50, // إخماد النار
    CLERK_FINE: 50, // أطفأها الموظف بدلاً من اللاعب
    IDLE_LIMIT: 25, // لم يأخذ الطفاية خلال 25 ث ← يأتي الموظف (مهلة أطول: الوقت متوقف أثناء الحريق)
    TOTAL_LIMIT: 40, // أخذها لكنه لم يطفئها خلال 40 ث من البداية ← يأتي الموظف
    BACKUP_AFTER: 7, // الموظف غير متاح (جهاز بطيء): فريق السلامة يطفئها بعد 7 ث من الاستدعاء
    SPRAY_TIME: 2.4, // ثوانٍ من الرش المتواصل لإخماد اللهب
    SPRAY_R: 3.6, // مدى الرش
    TAKE_R: 2.1, // القرب من العمود لأخذ الطفاية أو إعادتها
    TOO_CLOSE: 1.15, // لا يدخل اللاعب في اللهب
    RETURN_LIMIT: 45, // إن لم يُعِدها بعد الإخماد تُسترجَع تلقائياً
    CHANCE: 0.75, // احتمال حدوث الحريق في الوردية
    WINDOW: [45, 120], // ثانية من بداية الوردية
  };

  /* من يُطفئ ومتى؟ يُرجع الإجراء التالي للحالة المعطاة */
  function decide(st) {
    if (st.out || !st.on) return "none";
    if (st.clerkCalled) return "wait-clerk";
    if (!st.taken && st.t >= RULES.IDLE_LIMIT) return "call-clerk";
    if (st.taken && st.t >= RULES.TOTAL_LIMIT) return "call-clerk";
    return "player";
  }
  /* حصيلة النقاط حسب ما حدث (للتقرير والاختبار) */
  function outcome(st) {
    let pts = 0;
    if (st.taken) pts += RULES.TAKE_PTS;
    if (st.by === "player") pts += RULES.PUT_OUT_PTS;
    if (st.by === "clerk" || st.by === "team") pts -= RULES.CLERK_FINE;
    return pts;
  }
  const SmallFireRules = { RULES, decide, outcome };
  if (typeof module !== "undefined" && module.exports) module.exports = SmallFireRules;
  if (typeof window === "undefined") return;
  window.SmallFireRules = SmallFireRules;

  const T = (a, e) => (window.I18N ? I18N.T(a, e) : a);
  const rnd = (a, b) => a + Math.random() * (b - a);

  /* ---------- الحالة ---------- */
  const F = {
    on: false, // النار مشتعلة أو في طور الانطفاء
    out: false,
    t: 0, // منذ بداية الحريق
    clock: 0, // ساعة الوردية
    at: null, // موعد الحريق في هذه الوردية (null = لا حريق)
    done: false, // حدث مرة في الوردية
    taken: false, // اللاعب أخذ الطفاية من العمود
    holding: false, // اللاعب يحملها الآن
    hp: 1, // 1 = مشتعلة بالكامل، 0 = انطفأت
    size: 0.7, // تكبر مع الوقت
    spraying: false, // اللاعب يرش
    clerkCalled: false,
    clerkSpray: false,
    calledT: 0,
    backup: false,
    by: null, // player · clerk · team · drill
    outT: 0,
    warnedHeat: false,
    chip: null,
    g: null,
  };

  /* ---------- البناء ---------- */
  let V = null; // عناصر المشهد
  function softTex(stops) {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const x = c.getContext("2d");
    const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    stops.forEach(([o, col]) => gr.addColorStop(o, col));
    x.fillStyle = gr;
    x.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }
  function flameTex() {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 128;
    const x = c.getContext("2d");
    const gr = x.createRadialGradient(32, 96, 2, 32, 80, 60);
    gr.addColorStop(0, "rgba(255,250,210,1)");
    gr.addColorStop(0.25, "rgba(255,200,70,.95)");
    gr.addColorStop(0.55, "rgba(255,110,20,.6)");
    gr.addColorStop(1, "rgba(200,40,0,0)");
    x.fillStyle = gr;
    x.beginPath();
    x.moveTo(32, 2);
    x.bezierCurveTo(58, 50, 62, 92, 32, 126);
    x.bezierCurveTo(2, 92, 6, 50, 32, 2);
    x.fill();
    return new THREE.CanvasTexture(c);
  }
  function particles(n, mat) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const p = new THREE.Points(geo, mat);
    p.frustumCulled = false;
    p.userData.v = new Float32Array(n * 3);
    p.userData.life = new Float32Array(n).fill(-1);
    p.userData.next = 0;
    return p;
  }
  function emit(p, x, y, z, vx, vy, vz, life) {
    const i = p.userData.next;
    p.userData.next = (i + 1) % p.userData.life.length;
    const a = p.geometry.attributes.position.array,
      v = p.userData.v;
    a[i * 3] = x;
    a[i * 3 + 1] = y;
    a[i * 3 + 2] = z;
    v[i * 3] = vx;
    v[i * 3 + 1] = vy;
    v[i * 3 + 2] = vz;
    p.userData.life[i] = life;
  }
  function stepParticles(p, dt, drag, lift) {
    const a = p.geometry.attributes.position.array,
      v = p.userData.v,
      L = p.userData.life;
    for (let i = 0; i < L.length; i++) {
      if (L[i] <= 0) {
        a[i * 3 + 1] = -50; // مخفي تحت الأرض
        continue;
      }
      L[i] -= dt;
      const k = Math.exp(-drag * dt); // مستقل عن معدل الإطارات
      v[i * 3] *= k;
      v[i * 3 + 2] *= k;
      v[i * 3 + 1] = v[i * 3 + 1] * k + lift * dt;
      a[i * 3] += v[i * 3] * dt;
      a[i * 3 + 1] += v[i * 3 + 1] * dt;
      a[i * 3 + 2] += v[i * 3 + 2] * dt;
    }
    p.geometry.attributes.position.needsUpdate = true;
  }

  function build() {
    if (V || typeof S === "undefined" || typeof THREE === "undefined") return;
    // المنصة الموجودة أصلاً في المستودع يسار غرفة التجميد (pallet في game.js) هي التي تشتعل
    const pal = S.children.find((o) => o.isGroup && Math.abs(o.position.x - RULES.POS.x) < 0.05 && Math.abs(o.position.z - RULES.POS.z) < 0.05 && o.position.y < 0.05);
    const g = new THREE.Group();
    g.position.set(RULES.POS.x, 0, RULES.POS.z);
    V = { g, pal };
    // مواد خاصة بهذه المنصة فقط حتى يتفحم كرتونها دون غيرها
    V.burnable = [];
    if (pal)
      pal.children.forEach((m) => {
        if (!m.isMesh) return;
        m.material = m.material.clone();
        V.burnable.push({ m, c: m.material.color.clone(), o: m.material.opacity });
      });
    // أثر احتراق على الأرض
    const scorch = new THREE.Mesh(new THREE.CircleGeometry(1.05, 28), new THREE.MeshBasicMaterial({ map: softTex([[0, "rgba(10,8,6,.85)"], [0.6, "rgba(20,14,10,.5)"], [1, "rgba(0,0,0,0)"]]), transparent: true, depthWrite: false }));
    scorch.material.opacity = 0; // يظهر الأثر مع الاحتراق فقط
    scorch.rotation.x = -Math.PI / 2;
    scorch.position.y = 0.015;
    g.add(scorch);
    V.scorch = scorch;
    // ألسنة اللهب: صور دائمة المواجهة للكاميرا بمزج مضيء
    const ftex = flameTex();
    const body = new THREE.SpriteMaterial({ map: ftex, color: 0xff7a1a, depthWrite: false, transparent: true, toneMapped: false });
    const core = new THREE.SpriteMaterial({ map: ftex, color: 0xffe27a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false });
    V.flames = [];
    for (let i = 0; i < 11; i++) {
      const s = new THREE.Sprite(i % 3 ? body : core);
      const a = (i / 9) * Math.PI * 2;
      s.userData = { ox: Math.cos(a) * (i % 3 ? 0.42 : 0.14), oz: Math.sin(a) * (i % 3 ? 0.34 : 0.14), ph: Math.random() * 10, base: (i % 3 ? 0.85 : 0.8) + Math.random() * 0.45 };
      s.renderOrder = i % 3 ? 2 : 3;
      g.add(s);
      V.flames.push(s);
    }
    // الإضاءة المتراقصة
    V.light = new THREE.PointLight(0xff7a26, 0, 11, 2);
    V.light.position.set(0, 1.2, 0.3);
    g.add(V.light);
    S.add(g);
    // الدخان والشرر وغيمة الطفاية في المشهد مباشرة (إحداثيات عالمية)
    V.smoke = particles(46, new THREE.PointsMaterial({ map: softTex([[0, "rgba(70,70,74,.75)"], [1, "rgba(70,70,74,0)"]]), size: 1.9, transparent: true, depthWrite: false, opacity: 0.8 }));
    V.embers = particles(30, new THREE.PointsMaterial({ map: softTex([[0, "rgba(255,220,120,1)"], [1, "rgba(255,90,0,0)"]]), size: 0.18, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    V.spray = particles(140, new THREE.PointsMaterial({ map: softTex([[0, "rgba(255,255,255,.95)"], [1, "rgba(235,240,245,0)"]]), size: 1.1, transparent: true, depthWrite: false, opacity: 0.95 }));
    S.add(V.smoke, V.embers, V.spray);
    // طفاية في يد اللاعب: نسخة من طفاية العمود
    const src = window.Hazards && Hazards.extinguisher && Hazards.extinguisher();
    if (src) {
      V.hand = src.clone(true);
      V.hand.visible = false;
      V.hand.scale.setScalar(1.25); // قامة اللاعب في اللعبة ≈ 3.1 وحدة (طلب المستخدم: أكبر قليلاً)
      V.hand.rotation.order = "YXZ";
      V.hand.position.set(0, 0, 0);
      V.hand.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(V.hand);
      V.top = bb.max.y; // من القاعدة إلى المقبض
      V.handY = 1.6 - bb.max.y; // احتياط حين لا تتوفر عظمة اليد
      S.add(V.hand);
    }
  }

  // الكرتون والغلاف البلاستيكي يسودّان تدريجياً، والغلاف يذوب (يقل ظهوره)
  const CHAR = typeof THREE !== "undefined" ? new THREE.Color(0x1a1410) : null;
  function burnLook(k) {
    if (!V) return;
    V.burnable.forEach(({ m, c, o }) => {
      m.material.color.copy(c).lerp(CHAR, 0.85 * k);
      if (m.material.transparent) m.material.opacity = o * (1 - 0.7 * k);
    });
  }

  /* ---------- الصوت: طقطقة اللهب وهسهسة الرش (Web Audio، تُفصل العقد بعد انتهائها) ---------- */
  let noiseBuf = null;
  function noise() {
    if (noiseBuf || typeof actx === "undefined" || !actx) return noiseBuf;
    noiseBuf = actx.createBuffer(1, actx.sampleRate * 0.5, actx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return noiseBuf;
  }
  function audioOk() {
    return typeof soundEnabled !== "undefined" && soundEnabled && typeof actx !== "undefined" && actx && !document.hidden && typeof sfxOut === "function";
  }
  function crackle(vol) {
    if (!audioOk() || !noise()) return;
    const src = actx.createBufferSource(),
      f = actx.createBiquadFilter(),
      gn = actx.createGain(),
      at = actx.currentTime;
    src.buffer = noiseBuf;
    f.type = "bandpass";
    f.frequency.value = rnd(900, 2600);
    f.Q.value = 1.4;
    gn.gain.setValueAtTime(0.0001, at);
    gn.gain.exponentialRampToValueAtTime(0.05 * vol + 0.0001, at + 0.005);
    gn.gain.exponentialRampToValueAtTime(0.0001, at + rnd(0.03, 0.09));
    src.connect(f);
    f.connect(gn);
    gn.connect(sfxOut());
    src.start(at, Math.random() * 0.4, 0.12);
    src.onended = () => {
      src.disconnect();
      f.disconnect();
      gn.disconnect();
    };
  }
  let hiss = null;
  function sprayAudio(on) {
    if (on && !hiss && audioOk() && noise()) {
      const src = actx.createBufferSource(),
        f = actx.createBiquadFilter(),
        gn = actx.createGain();
      src.buffer = noiseBuf;
      src.loop = true;
      f.type = "highpass";
      f.frequency.value = 2400;
      gn.gain.value = 0.045;
      src.connect(f);
      f.connect(gn);
      gn.connect(sfxOut());
      src.start();
      hiss = { src, f, gn };
    } else if (!on && hiss) {
      const h = hiss;
      hiss = null;
      try {
        h.src.stop();
      } catch (e) {
        /* تم إيقافه */
      }
      h.src.disconnect();
      h.f.disconnect();
      h.gn.disconnect();
    }
  }

  /* جرس إنذار الحريق الصغير (طلب المستخدم 06/12): جرس كهربائي متقطع — طرقات معدنية سريعة (~18/ث)
     لمدة 1.6 ث ثم سكون 1 ث، ما دامت النار مشتعلة. مختلف عمداً عن صفارة الإخلاء snd('fire') في الحريق الكبير
     كي لا يتعلم الموظف أن «الصفارة لا تعني الإخلاء». بلا رسالة منطقة التجمع، ويتوقف فور الإخماد أياً كان المُطفئ. */
  const BELL = { ON: 1.6, GAP: 1.0, RATE: 18, VOL: 0.07 };
  let bellNodes = null,
    bellT = 0;
  function bellBurst() {
    if (!audioOk()) return;
    const at = actx.currentTime + 0.02,
      gn = actx.createGain(),
      oscs = [
        [1040, 1],
        [2870, 0.45],
        [5620, 0.2],
      ].map(([f, a]) => {
        const o = actx.createOscillator(),
          g = actx.createGain();
        o.type = "sine";
        o.frequency.value = f;
        g.gain.value = a;
        o.connect(g);
        g.connect(gn);
        o.start(at);
        o.stop(at + BELL.ON + 0.1);
        return { o, g };
      });
    gn.gain.setValueAtTime(0.0001, at);
    const step = 1 / BELL.RATE;
    for (let k = 0, t = at; t < at + BELL.ON; k++, t = at + k * step) {
      gn.gain.setValueAtTime(BELL.VOL, t);
      gn.gain.exponentialRampToValueAtTime(BELL.VOL * 0.18, t + step * 0.92);
    }
    gn.gain.setValueAtTime(BELL.VOL * 0.18, at + BELL.ON);
    gn.gain.exponentialRampToValueAtTime(0.0001, at + BELL.ON + 0.08);
    gn.connect(sfxOut());
    const n = { gn, oscs };
    bellNodes = n;
    oscs[0].o.onended = () => {
      oscs.forEach((x) => (x.o.disconnect(), x.g.disconnect()));
      gn.disconnect();
      if (bellNodes === n) bellNodes = null;
    };
  }
  function bell(on, dt) {
    if (!on) {
      bellT = 0;
      if (bellNodes) {
        const n = bellNodes;
        bellNodes = null;
        try {
          n.gn.gain.cancelScheduledValues(actx.currentTime);
          n.gn.gain.setValueAtTime(0.0001, actx.currentTime);
          n.oscs.forEach((x) => x.o.stop());
        } catch (e) {
          /* انتهى أصلاً */
        }
      }
      return;
    }
    bellT -= dt;
    if (bellT <= 0) {
      bellT = BELL.ON + BELL.GAP;
      bellBurst();
    }
  }

  /* ---------- الواجهة ---------- */
  function chip(on, txt, tm) {
    if (!F.chip) {
      const hudEl = document.getElementById("hud");
      if (!hudEl) return;
      F.chip = document.createElement("div");
      F.chip.id = "smallfire-chip";
      F.chip.setAttribute("role", "status");
      F.chipTx = document.createElement("span");
      F.chipTm = document.createElement("b");
      const x = document.createElement("button");
      x.type = "button";
      x.className = "sf-x";
      x.textContent = "×";
      x.setAttribute("aria-label", "close");
      x.addEventListener("click", (e) => {
        e.stopPropagation();
        F.chipClosed = true;
        F.chip.classList.remove("on");
      });
      F.chip.append(F.chipTx, F.chipTm, x);
      hudEl.appendChild(F.chip);
    }
    F.chip.classList.toggle("on", on && !F.chipClosed);
    if (!on) F.chipFull = "";
    if (txt !== undefined && txt !== F.chipFull) {
      // كتابة حرفاً حرفاً بسرعة كلما تغيّرت الجملة (العدّاد يتحدّث بلا إعادة كتابة)
      F.chipFull = txt;
      clearInterval(F.chipIv);
      const chars = Array.from(txt);
      let n = 0;
      F.chipTx.textContent = "";
      F.chipIv = setInterval(() => {
        n += 1;
        F.chipTx.textContent = chars.slice(0, n).join("");
        if (n >= chars.length) clearInterval(F.chipIv);
      }, 20);
    }
    if (F.chipTm) F.chipTm.textContent = tm || "";
  }
  function chipUpdate() {
    if (!F.holding && (!F.on || F.out)) return chip(false);
    let txt,
      tm = "";
    if (F.on && !F.out) {
      if (F.clerkCalled) txt = "🔥 " + T("الموظف في الطريق", "A colleague is coming");
      else if (!F.taken) {
        txt = "🔥 " + T("حريق صغير — خذ الطفاية", "Small fire — grab the extinguisher");
        tm = Math.max(0, Math.ceil(RULES.IDLE_LIMIT - F.t)) + T(" ث", "s");
      } else if (F.spraying) {
        txt = "🧯 " + T("استمر بالرش", "Keep spraying");
        tm = Math.round((1 - F.hp) * 100) + "%";
      } else if (distFire() < RULES.SPRAY_R) txt = "🧯 " + T("اضغط ✋ للرش", "Press ✋ to spray");
      else {
        txt = "🧯 " + T("اذهب إلى النار", "Head to the fire");
        tm = Math.max(0, Math.ceil(RULES.TOTAL_LIMIT - F.t)) + T(" ث", "s");
      }
    } else txt = "↩️ " + T("أعد الطفاية لعمودها", "Return the extinguisher");
    chip(true, txt, tm);
  }

  /* ---------- لفت الانتباه: مؤشرات على حافة الشاشة + توهج جانبي + تنبيه صوتي ----------
     مؤشر 🔥 يقود إلى النار، ومؤشر 🧯 إلى الطفاية حتى يأخذها اللاعب. إن كان الهدف داخل الكادر
     يطفو المؤشر فوقه، وإن كان خارجه يلتصق بحافة الشاشة مع سهم يشير إليه والمسافة بالأمتار. */
  const PT = {};
  function pointerEl(kind) {
    if (PT[kind]) return PT[kind];
    const host = document.getElementById("hud") || document.body;
    const el = document.createElement("div");
    el.className = "sf-ptr sf-" + kind;
    el.setAttribute("aria-hidden", "true");
    el.innerHTML = '<i class="sf-arr"></i><span class="sf-ic">' + (kind === "fire" ? "🔥" : "🧯") + '</span><b class="sf-d"></b>';
    host.appendChild(el);
    PT[kind] = { el, arr: el.querySelector(".sf-arr"), d: el.querySelector(".sf-d") };
    return PT[kind];
  }
  let PV = null;
  function placePointer(kind, show, x, y, z) {
    const p = pointerEl(kind);
    p.el.classList.toggle("on", !!show);
    if (!show || typeof C === "undefined") return null;
    PV = PV || new THREE.Vector3();
    PV.set(x, y, z).project(C);
    const W = innerWidth,
      H = innerHeight,
      behind = PV.z > 1;
    let sx = (PV.x * 0.5 + 0.5) * W,
      sy = (-PV.y * 0.5 + 0.5) * H;
    if (behind) {
      sx = W - sx;
      sy = H - 10;
    }
    const m = 50, // يترك مكاناً للسهم داخل الشاشة
      top = 96; // تحت شريط النقاط
    const inside = !behind && sx > m && sx < W - m && sy > top && sy < H - m;
    let side = "";
    if (!inside) {
      const cx = W / 2,
        cy = H / 2;
      const dx = sx - cx,
        dy = sy - cy;
      const k = Math.min(dx ? (dx > 0 ? W - m - cx : m - cx) / dx : 1e9, dy ? (dy > 0 ? H - m - cy : top - cy) / dy : 1e9);
      sx = cx + dx * k;
      sy = cy + dy * k;
      p.arr.style.transform = "rotate(" + Math.atan2(dy, dx) + "rad)";
      side = dx < 0 ? "left" : "right";
    }
    p.el.classList.toggle("edge", !inside);
    p.el.style.transform = "translate(" + Math.round(sx) + "px," + Math.round(sy) + "px)";
    p.d.textContent = Math.round(Math.hypot(px.x - x, px.z - z)) + T(" م", " m");
    return inside ? "in" : side;
  }
  let edgeEl = null;
  function edgeGlow(side, strong) {
    if (!edgeEl) {
      edgeEl = document.createElement("div");
      edgeEl.id = "sf-edge";
      edgeEl.setAttribute("aria-hidden", "true");
      document.body.appendChild(edgeEl);
    }
    edgeEl.className = side ? "on " + side + (strong ? " strong" : "") : "";
  }
  let beepT = 0;
  function attention(dt) {
    const burning = F.on && !F.out;
    const P = RULES.POS;
    /* مؤشر 🔥 يحجب النار والطرود إن بقي فوقها: نخفيه حين يقترب اللاعب بالطفاية (أو يصل الموظف المستدعى) ويبقى على الحافة إن كانت النار خارج الكادر */
    const nearFire = F.taken && Math.hypot(px.x - P.x, px.z - P.z) < 12;
    let fireSide = placePointer("fire", burning && !nearFire, P.x, 3.0, P.z);
    if (fireSide === "in" && F.clerkCalled) {
      PT.fire.el.classList.remove("on");
      fireSide = "all";
    }
    const w = wallSpot();
    placePointer("ext", burning && !F.taken && !F.clerkCalled, w.x, 3.0, w.z - 1.2);
    // توهج برتقالي على جانب الشاشة الذي فيه النار (قوي في أول ثانيتين)
    edgeGlow(burning && !F.taken ? fireSide === "in" ? "all" : fireSide || "all" : "", burning && F.t < 2.2);
    // تنبيه صوتي قصير كل 3 ث حتى يأخذ الطفاية (ويتوقف عند استدعاء الموظف)
    if (burning && !F.taken && !F.clerkCalled) {
      beepT -= dt;
      if (beepT <= 0) {
        beepT = 3;
        if (typeof snd === "function") snd("warn");
        if (typeof vib === "function" && F.t < 8) vib(60);
      }
    } else beepT = 0;
  }

  /* ---------- مساعدات ---------- */
  const wallSpot = () => (window.Hazards && Hazards.extSpot ? Hazards.extSpot() : { x: -24, z: -11.4 });
  const distFire = () => Math.hypot(px.x - RULES.POS.x, px.z - RULES.POS.z);
  const distWall = () => {
    const w = wallSpot();
    return Math.hypot(px.x - w.x, px.z - w.z);
  };
  function wallExt(visible) {
    const e = window.Hazards && Hazards.extinguisher && Hazards.extinguisher();
    if (e) e.visible = visible;
  }
  /* رسائل الحريق في بطاقة خاصة على يمين الشاشة (لا في عمود الرسائل على اليسار): خلفية شفافة والنص واضح.
     رسالتان متتاليتان تتكدسان (الأحدث فوق)، وكل بطاقة تختفي وحدها بعد مدة تكفي لقراءتها. */
  let sfBox = null;
  function say(txt, col, ms) {
    const host = document.getElementById("stage") || document.body;
    if (!host || typeof document === "undefined") return typeof toast === "function" && toast(txt, col, ms);
    if (!sfBox || !sfBox.isConnected) {
      sfBox = document.createElement("div");
      sfBox.id = "sf-msg";
      sfBox.setAttribute("role", "status");
      sfBox.setAttribute("aria-live", "polite");
      host.appendChild(sfBox);
    }
    const t = window.I18N && I18N.t ? I18N.t(txt) : txt;
    for (const old of sfBox.children) if (old.dataset.full === t) old.remove();
    const el = document.createElement("div");
    el.className = "sf-card";
    el.dataset.full = t;
    if (col) el.style.setProperty("--sf", col);
    const tx = document.createElement("span");
    tx.className = "sf-tx";
    const x = document.createElement("button");
    x.type = "button";
    x.className = "sf-x";
    x.textContent = "×";
    x.setAttribute("aria-label", "close");
    el.append(tx, x);
    let tm = 0,
      iv = 0;
    const kill = () => {
      clearInterval(iv);
      clearTimeout(tm);
      el.classList.remove("on");
      setTimeout(() => el.remove(), 350);
    };
    x.addEventListener("click", (e) => {
      e.stopPropagation();
      kill();
    });
    sfBox.prepend(el);
    while (sfBox.children.length > 2) sfBox.lastChild.remove();
    requestAnimationFrame(() => el.classList.add("on"));
    // كتابة حرفاً حرفاً بسرعة، مع مؤشر وامض حتى تنتهي الجملة
    const chars = Array.from(t);
    let n = 0;
    tx.textContent = "";
    el.classList.add("typing");
    iv = setInterval(() => {
      n += 1;
      tx.textContent = chars.slice(0, n).join("");
      if (n >= chars.length) {
        clearInterval(iv);
        el.classList.remove("typing");
      }
    }, 26);
    const life = Math.max(ms || 0, Math.min(6500, 2200 + t.length * 40));
    tm = setTimeout(kill, life);
  }
  function addScore(d, tag, col) {
    if (d < 0) d = -Math.min(score, -d);
    score += d;
    if (d && typeof spawnFloatTag === "function") spawnFloatTag((d > 0 ? "+" : "−") + Math.abs(d) + " " + tag, col, d > 0 ? "big" : undefined);
    if (typeof hud === "function") hud();
    return d;
  }

  function busy() {
    return (
      !run ||
      (typeof fire !== "undefined" && (fire.active || fire.keypad)) ||
      (typeof introHold !== "undefined" && introHold) ||
      (typeof caoQ !== "undefined" && caoQ.active) ||
      (typeof frzP !== "undefined" && frzP.active) ||
      (typeof cardP !== "undefined" && cardP.active) ||
      (typeof uldP !== "undefined" && uldP.active) ||
      (typeof STUDY !== "undefined" && STUDY.on) ||
      (typeof demo !== "undefined" && (demo.insp || demo.truck)) ||
      // المفتش في المستودع: لا يبدأ الحريق الصغير حتى يخرج (لا يتصادف الحدثان)
      (typeof inspector !== "undefined" && inspector.active) ||
      (typeof time !== "undefined" && time < 25) ||
      !!(window.Hazards && Hazards.active)
    );
  }

  /* ---------- دورة الحريق ---------- */
  function start() {
    F.chipClosed = false;
    build();
    if (!V) return false;
    Object.assign(F, { on: true, out: false, t: 0, hp: 1, size: 0.7, taken: false, spraying: false, clerkCalled: false, clerkSpray: false, backup: false, by: null, outT: 0, warnedHeat: false, done: true });
    burnLook(0);
    V.scorch.material.opacity = 0;
    if (typeof snd === "function") snd("warn");
    if (typeof vib === "function") vib([120, 80, 120]);
    // لا رسالة هنا: الشارة نفسها تقول «حريق صغير — خذ الطفاية» فلا نكرّرها بطاقةً على اليمين
    chipUpdate();
    return true;
  }

  function putOut(by) {
    if (!F.on || F.out) return;
    F.out = true;
    F.by = by;
    F.outT = 0;
    F.spraying = false;
    sprayAudio(false);
    bell(false); // الإنذار يتوقف فور الإخماد
    if (by === "player") {
      addScore(RULES.PUT_OUT_PTS, "🧯", "#69f0ae");
      if (typeof snd === "function") snd("ok", 1.2);
      say("✅ " + T("أخمدت الحريق! +", "Fire put out! +") + RULES.PUT_OUT_PTS + T(" — أعد الطفاية", " — return the extinguisher"), "#69f0ae", 4600);
      if (window.AmbientStaff && AmbientStaff.release) AmbientStaff.release();
    } else if (by === "drill") {
      // إنذار الحريق الكبير بدأ: فريق الطوارئ يتولى الأمر بلا خصم
    } else {
      const lost = -addScore(-RULES.CLERK_FINE, "🔥", "#ff5252");
      if (typeof snd === "function") snd("error");
      say("🧯 " + (by === "clerk" ? T("أطفأ الموظف الحريق بدلاً منك", "A colleague put the fire out for you") : T("فريق السلامة أطفأ الحريق", "The safety team put the fire out")) + (lost ? " −" + lost : "") + "", "#ff8a65", 5200);
      if (typeof logMistake === "function") logMistake({ k: "smallfire", pts: lost, by });
    }
    chipUpdate();
  }

  function finish() {
    F.on = false;
    F.out = false;
    if (V) V.light.intensity = 0; // تبقى المنصة متفحمة حتى نهاية الوردية
    if (!F.holding) chip(false);
    else chipUpdate();
  }

  function returnExt(auto) {
    if (!F.holding) return;
    F.holding = false;
    wallExt(true);
    if (V && V.hand) V.hand.visible = false;
    say(auto ? "↩️ " + T("أُعيدت الطفاية للتعبئة", "Extinguisher returned for refilling") : "↩️ " + T("أعدت الطفاية — أُبلغ عنها للتعبئة", "Extinguisher returned and reported"), "#8fd3ff", 3600);
    if (typeof snd === "function") snd("place");
    if (!F.on) chip(false);
    else chipUpdate();
  }

  /* زر ✋ / النقر: يُستدعى من act() في game.js قبل أي تفاعل آخر. يُرجع true إن استهلك الضغطة */
  function act() {
    if (!run) return false;
    if (F.holding) {
      if (F.on && !F.out && distFire() < RULES.SPRAY_R) {
        F.spraying = true;
        chipUpdate();
        return true;
      }
      if (distWall() < RULES.TAKE_R) {
        // لا تُعاد الطفاية والنار ما زالت مشتعلة (طلب المستخدم 06/12)
        if (F.on && !F.out) {
          if (typeof snd === "function") snd("error");
          say("🔥 " + T("لا تُعِد الطفاية والنار مشتعلة — أطفئها أولاً", "Don't return the extinguisher while the fire burns — put it out first"), "#ff7043", 2800);
          return true;
        }
        returnExt(false);
        return true;
      }
      if (typeof snd === "function") snd("warn");
      say(F.on && !F.out ? "🧯 " + T("اقترب أكثر من النار ثم اضغط ✋", "Get closer to the fire, then press ✋") : "↩️ " + T("يداك مشغولتان بالطفاية — أعدها إلى عمودها أولاً", "Your hands hold the extinguisher — return it to its post first"), "#ffd54a", 2600);
      return true;
    }
    if (F.on && !F.out && !F.taken && distWall() >= RULES.TAKE_R) {
      // العمل متوقف حتى يُطفأ الحريق (قرار المستخدم): لا التقاط طرود ولا رافعة بيدين فارغتين.
      // من يحمل طرداً أو القطة يستطيع وضعه أولاً، فتمر الضغطة إلى act() المعتاد.
      const petHeld = window.Prog && Prog.petHeld && Prog.petHeld();
      if ((typeof held !== "undefined" && held) || petHeld) return false;
      if (typeof snd === "function") snd("error");
      say("🔥 " + T("أطفئ الحريق أولاً — الحزام متوقف", "Put the fire out first — belt stopped"), "#ff7043", 2600);
      return true;
    }
    if (F.on && !F.out && !F.taken && distWall() < RULES.TAKE_R) {
      const petHeld = window.Prog && Prog.petHeld && Prog.petHeld();
      if ((typeof held !== "undefined" && held) || petHeld) {
        if (typeof snd === "function") snd("error");
        say("✋ " + T("ضع ما في يدك أولاً ثم خذ الطفاية", "Put down what you are carrying, then take the extinguisher"), "#ffd54a", 2800);
        return true;
      }
      F.taken = true;
      F.holding = true;
      wallExt(false);
      if (V && V.hand) V.hand.visible = true;
      addScore(RULES.TAKE_PTS, "🧯", "#ffd54a");
      if (typeof snd === "function") snd("pick");
      say("🧯 " + T("أخذت الطفاية +", "Extinguisher taken +") + RULES.TAKE_PTS + T(" — وجّهها لقاعدة اللهب", " — aim at the base"), "#ffd54a", 3600);
      chipUpdate();
      return true;
    }
    return false;
  }

  /* هل يحمل اللاعب الطفاية؟ (لوضعية الذراعين في game.js) */
  function holding() {
    return F.holding;
  }

  const HP = typeof THREE !== "undefined" ? new THREE.Vector3() : null;
  function placeHand() {
    const y = typeof rig !== "undefined" ? rig.rotation.y : 0;
    const acr = typeof activeCharRig === "function" ? activeCharRig() : null;
    const live = acr && acr.root && acr.root.visible;
    const h = V.hand;
    if (F.spraying) {
      const p = live && acr.holdPoint ? acr.holdPoint(HP) : null;
      if (p) h.position.set(p.x + Math.sin(y) * 0.12, p.y - V.top * 0.62, p.z + Math.cos(y) * 0.12);
      else h.position.set(px.x + Math.sin(y) * 0.75, V.handY + 0.3, px.z + Math.cos(y) * 0.75);
      h.rotation.set(0.45, y + Math.PI, 0); // مائلة: الفوهة إلى قاعدة اللهب
    } else {
      const p = live && acr.handPoint ? acr.handPoint(HP) : null;
      // المقبض في الكف (أخفض قليلاً من الرسغ)، والجسم يتدلى بجانب الساق
      if (p) h.position.set(p.x, p.y - V.top + 0.06, p.z);
      else h.position.set(px.x + Math.sin(y) * 0.15 - Math.cos(y) * 0.48, V.handY, px.z + Math.cos(y) * 0.15 + Math.sin(y) * 0.48);
      h.rotation.set(0, y + Math.PI / 2, 0); // الخرطوم إلى الخلف بمحاذاة الساق
    }
  }

  /* ---------- التحديث كل إطار ---------- */
  let crackT = 0,
    chipT = 0;
  function update(dt) {
    if (typeof S === "undefined") return;
    if (!run) {
      if (F.on || F.holding) reset();
      return;
    }
    build(); // المنصة موجودة من بداية الوردية
    const now = performance.now() / 1000;
    // أثناء الرش يلتفت اللاعب نحو النار
    if (F.spraying && F.holding && typeof curRotY !== "undefined" && typeof rig !== "undefined") {
      curRotY = Math.atan2(RULES.POS.x - px.x, RULES.POS.z - px.z);
      rig.rotation.y = curRotY;
    }
    // اللاعب يحمل الطفاية: مقبضها في كفّه اليمنى وهو يمشي، وبين يديه مائلة نحو النار وهو يرش
    if (F.holding && V && V.hand) placeHand();
    animate(dt, now);
    if (V && F.on && !F.out) V.smoke.material.opacity = 0.8;
    if (dt <= 0) return;
    if (!(window.Hazards && Hazards.sweeping)) F.clock += dt; // موعد الحريق لا يمضي أثناء جولة التفتيش
    bell(F.on && !F.out, dt);

    // الموعد: مرة واحدة في الوردية باحتمال CHANCE
    if (!F.on && !F.done && F.at !== null && F.clock >= F.at) {
      if (busy() || !start()) F.at = F.clock + 3;
    }


    if (F.on) {
      // إنذار الحريق الكبير بدأ لسبب ما: يُلغى الحريق الصغير بلا خصم
      if (typeof fire !== "undefined" && fire.active && !F.out) {
        putOut("drill");
        if (window.AmbientStaff && AmbientStaff.release) AmbientStaff.release();
      }
      if (!F.out) {
        F.t += dt;
        F.size = Math.min(1.35, 0.7 + F.t * 0.018);
        // لا يدخل اللاعب في اللهب
        const d = distFire();
        if (d < RULES.TOO_CLOSE && d > 0.01) {
          const k = RULES.TOO_CLOSE / d;
          px.x = RULES.POS.x + (px.x - RULES.POS.x) * k;
          px.z = RULES.POS.z + (px.z - RULES.POS.z) * k;
          if (!F.warnedHeat) {
            F.warnedHeat = true;
            say("⚠️ " + T("لا تقترب من اللهب — رشّ من مسافة 2 إلى 3 أمتار", "Don't step into the flames — spray from 2–3 m away"), "#ffb74d", 3000);
          }
        }
        // الرش: من اللاعب (ضمن المدى) أو من الموظف
        const playerSpray = F.spraying && F.holding && d < RULES.SPRAY_R + 0.4;
        if (F.spraying && !playerSpray && d >= RULES.SPRAY_R + 0.4) F.spraying = false;
        if (playerSpray || F.clerkSpray) {
          F.hp = Math.max(0, F.hp - dt / RULES.SPRAY_TIME);
          sprayAudio(true);
          if (F.hp <= 0) putOut(playerSpray ? "player" : F.backup ? "team" : "clerk");
        } else sprayAudio(false);

        // من يطفئ؟
        const what = decide(F);
        if (what === "call-clerk") {
          F.clerkCalled = true;
          F.calledT = 0;
          const ok = window.AmbientStaff && AmbientStaff.respond && AmbientStaff.respond(RULES.POS.x, RULES.POS.z, onClerk, { stand: RULES.STAND, via: RULES.VIA });
          F.backup = !ok;
          if (typeof snd === "function") snd("warn");
        } else if (what === "wait-clerk") {
          F.calledT += dt;
          if (F.backup && F.calledT >= RULES.BACKUP_AFTER) {
            F.clerkSpray = true; // فريق السلامة (من خارج الكادر)
          }
        }
      } else {
        F.outT += dt;
        if (F.outT > 2.5) finish();
      }
    }

    if (F.holding && !F.on) {
      F.outT += dt;
      if (F.outT > RULES.RETURN_LIMIT) returnExt(true);
    }
    // الإعادة تلقائية عند الوقوف بجانب العمود بعد الإخماد
    if (F.holding && (!F.on || F.out) && distWall() < RULES.TAKE_R * 0.8) returnExt(false);

    attention(dt);
    chipT -= dt;
    if (chipT <= 0) {
      chipT = 0.25;
      chipUpdate();
    }
  }

  /* الموظف المتجول يُبلغنا بمراحل مهمته */
  function onClerk(ev) {
    if (ev === "spray") F.clerkSpray = true;
    if (ev === "abort") {
      // لم يستطع الوصول: فريق السلامة يتولى
      F.backup = true;
      F.calledT = Math.max(F.calledT, RULES.BACKUP_AFTER - 2);
    }
  }
  /* موضع فوهة طفاية الموظف أثناء الرش */
  function clerkNozzle() {
    const st = window.AmbientStaff && AmbientStaff.state;
    if (!st || st.state !== "respond") return null;
    return { x: st.x + Math.sin(st.yaw) * 1.1, y: 1.3, z: st.z + Math.cos(st.yaw) * 1.1, yaw: st.yaw };
  }

  function animate(dt, now) {
    if (!V) return;
    const burning = F.on && !F.out;
    const k = burning ? F.size * (0.25 + 0.75 * F.hp) : 0;
    // اللهب
    V.flames.forEach((s, i) => {
      const u = s.userData;
      const fl = 0.7 + 0.3 * Math.sin(now * (7 + (u.ph % 4)) + u.ph) + 0.14 * Math.sin(now * 23 + u.ph * 3);
      const h = u.base * k * fl * 2.1;
      s.visible = h > 0.02;
      s.scale.set(h * 0.46, h, 1);
      s.position.set(u.ox * F.size * 1.2, RULES.FLAME_Y + h * 0.42, u.oz * F.size * 1.2);
    });
    // الدخان الباقي يتلاشى بسرعة بعد الإخماد
    V.smoke.material.opacity = burning ? 0.8 : Math.max(0, V.smoke.material.opacity - dt * 0.5);
    V.light.intensity = burning ? (2.6 + 0.8 * Math.sin(now * 17) + 0.4 * Math.sin(now * 41)) * F.size * (0.3 + 0.7 * F.hp) : Math.max(0, V.light.intensity - dt * 3);
    // الكرتون يتفحم تدريجياً، والأثر الأسود يظهر
    if (F.on) {
      const ch = Math.min(1, F.t / 25);
      burnLook(ch);
      V.scorch.material.opacity = Math.min(1, F.t / 6);
    }
    if (dt > 0) {
      const P = RULES.POS;
      // الدخان: أكثف أثناء الاشتعال، وأبيض رمادي بعد الإخماد
      // بعد الإخماد: نفثة بيضاء قصيرة تخفت خلال ثانية واحدة ثم تتوقف
      const after = F.on && F.out ? Math.max(0, 1 - F.outT / 1.0) : 0;
      const rate = burning ? 9 * F.size : 7 * after;
      for (let i = 0; i < Math.floor(rate * dt + Math.random()); i++) emit(V.smoke, P.x + rnd(-0.3, 0.3), 1.1, P.z + rnd(-0.3, 0.3), rnd(-0.15, 0.15) + 0.12, rnd(0.6, 1.1), rnd(-0.15, 0.15), burning ? rnd(2.4, 3.6) : rnd(0.8, 1.3));
      V.smoke.material.color.setHex(burning ? 0x5a5a5e : 0xb8bcc2);
      stepParticles(V.smoke, dt, 0.25, 0.15);
      if (burning && Math.random() < dt * 14 * F.hp) emit(V.embers, P.x + rnd(-0.35, 0.35), 0.7, P.z + rnd(-0.35, 0.35), rnd(-0.5, 0.5), rnd(1.4, 2.6), rnd(-0.5, 0.5), rnd(0.6, 1.2));
      stepParticles(V.embers, dt, 0.6, -0.8);
      // غيمة المسحوق من فوهة اللاعب أو الموظف
      let noz = null;
      if (F.spraying && F.holding && V.hand) {
        const y = rig.rotation.y;
        noz = { x: V.hand.position.x + Math.sin(y) * 0.35, y: 1.3, z: V.hand.position.z + Math.cos(y) * 0.3, yaw: Math.atan2(P.x - px.x, P.z - px.z) };
      } else if (F.clerkSpray && !F.out) noz = clerkNozzle();
      if (noz) {
        for (let i = 0; i < Math.ceil(110 * dt); i++) {
          const a = noz.yaw + rnd(-0.14, 0.14),
            dist = Math.hypot(P.x - noz.x, P.z - noz.z),
            sp = rnd(3.2, 4.4) * Math.max(0.6, dist / 2.4); // يصل المسحوق إلى قاعدة اللهب
          emit(V.spray, noz.x, noz.y, noz.z, Math.sin(a) * sp, rnd(-0.7, -0.15), Math.cos(a) * sp, rnd(0.55, 0.9));
        }
      }
      stepParticles(V.spray, dt, 1.5, 0.6);
      // طقطقة اللهب حسب البعد
      crackT -= dt;
      if (burning && crackT <= 0) {
        crackT = rnd(0.06, 0.22);
        const vol = Math.max(0, 1 - distFire() / 26) * (0.4 + 0.6 * F.hp);
        if (vol > 0.03) crackle(vol);
      }
    }
  }

  function reset() {
    sprayAudio(false);
    bell(false);
    if (F.holding) {
      F.holding = false;
      wallExt(true);
    }
    if (V) {
      V.light.intensity = 0;
      burnLook(0);
      V.scorch.material.opacity = 0;
      if (V.hand) V.hand.visible = false;
      [V.smoke, V.embers, V.spray].forEach((p) => p.userData.life.fill(-1));
    }
    if (typeof document !== "undefined") {
      Object.keys(PT).forEach((k) => PT[k].el.classList.remove("on"));
      if (edgeEl) edgeEl.className = "";
    }
    Object.assign(F, { on: false, out: false, t: 0, clock: 0, done: false, taken: false, spraying: false, clerkCalled: false, clerkSpray: false, backup: false, by: null, hp: 1 });
    F.at = Math.random() < RULES.CHANCE ? rnd(RULES.WINDOW[0], RULES.WINDOW[1]) : null;
    chip(false);
  }
  reset();

  window.SmallFire = {
    update,
    reset,
    act,
    holding,
    state: F,
    rules: RULES,
    get active() {
      return F.on && !F.out;
    },
    // وقت الوردية لا ينقص من اشتعال النار حتى تعود الطفاية إلى عمودها
    clockFrozen() {
      return (F.on && !F.out) || holding();
    },
    // للاختبار اليدوي: SmallFire._start()
    _start() {
      F.done = false;
      return start();
    },
  };
})();
