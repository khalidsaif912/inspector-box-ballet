/* ===== بابا الدخول في أقصى اليمين وأقصى اليسار =====
   المفتش والرافعة المتهورة والموظف المتجول كانوا يظهرون من الجدار ويختفون فيه.
   الآن في كل جدار جانبي فتحة حقيقية (game.js يقطعها: DOCK) وفيها باب رصيف لفّاف:
   - يرتفع الباب حين يقترب أحدهم من الجهتين، ويُغلق بعد مروره بثانية.
   - ضوء أعلى الباب: أحمر مغلق، أخضر مفتوح، ومعه صفير تنبيه خفيف عند الفتح.
   - خلف الباب ساحة خارجية (أرضية إسفلت وخلفية مدرج وسماء) تتبع نهار/ليل ambience.js،
     وبقعة ضوء نهاري على أرضية المستودع حين يكون مفتوحاً.
   game.js يستدعي DockDoors.update(dt, rawDt) كل إطار. يقرأ متغيرات اللعبة العامة. */
(function () {
  "use strict";

  const D = {
    built: false,
    doors: [],
  };
  const NEAR = 8; // مسافة الاقتراب من الجدار التي تفتح الباب
  const HOLD = 1.1; // يبقى مفتوحاً بعد المرور

  const tex = (w, h, draw) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    draw(c.getContext("2d"), w, h);
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    return t;
  };

  function build() {
    if (D.built || typeof S === "undefined" || typeof DOCK === "undefined") return false;
    D.built = true;
    const { z, w, h } = DOCK;
    // ألواح الباب اللفّاف: خطوط أفقية معدنية
    const slatTex = tex(64, 256, (g, W, H) => {
      g.fillStyle = "#8c99a6";
      g.fillRect(0, 0, W, H);
      for (let y = 0; y < H; y += 12) {
        g.fillStyle = "rgba(0,0,0,.28)";
        g.fillRect(0, y, W, 2);
        g.fillStyle = "rgba(255,255,255,.12)";
        g.fillRect(0, y + 3, W, 1);
      }
      g.fillStyle = "#f5c400";
      g.fillRect(0, H - 14, W, 14);
      g.fillStyle = "#151515";
      for (let x = -14; x < W; x += 14) {
        g.beginPath();
        g.moveTo(x, H);
        g.lineTo(x + 7, H);
        g.lineTo(x + 14, H - 14);
        g.lineTo(x + 7, H - 14);
        g.fill();
      }
    });
    const steel = new THREE.MeshStandardMaterial({ color: 0x2b3138, roughness: 0.55, metalness: 0.5 });
    const yellow = new THREE.MeshStandardMaterial({ color: 0xf5c400, roughness: 0.5 });
    // الساحة الخارجية: مدرج وسماء — تُرى فقط من فتحة الباب
    const apron = tex(1024, 512, (g, W, H) => {
      const sky = g.createLinearGradient(0, 0, 0, H * 0.62);
      sky.addColorStop(0, "#7fb3e6");
      sky.addColorStop(1, "#dbe9f5");
      g.fillStyle = sky;
      g.fillRect(0, 0, W, H * 0.62);
      g.fillStyle = "#8d969e"; // مبانٍ بعيدة وبرج المراقبة
      g.fillRect(40, H * 0.5, 260, H * 0.12);
      g.fillRect(700, H * 0.47, 220, H * 0.15);
      g.fillRect(520, H * 0.28, 22, H * 0.34);
      g.fillRect(500, H * 0.24, 62, H * 0.06);
      g.fillStyle = "#5d666e"; // المدرج
      g.fillRect(0, H * 0.62, W, H * 0.38);
      g.fillStyle = "#e9edf0";
      for (let x = 0; x < W; x += 90) g.fillRect(x, H * 0.8, 50, 6);
      g.fillStyle = "#f2c200";
      g.fillRect(0, H * 0.7, W, 4);
      // طائرة شحن متوقفة
      g.fillStyle = "#f3f5f7";
      g.beginPath();
      g.ellipse(360, H * 0.58, 150, 20, 0, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.moveTo(330, H * 0.58);
      g.lineTo(250, H * 0.66);
      g.lineTo(290, H * 0.66);
      g.lineTo(400, H * 0.59);
      g.fill();
      g.beginPath();
      g.moveTo(490, H * 0.57);
      g.lineTo(520, H * 0.47);
      g.lineTo(535, H * 0.47);
      g.lineTo(515, H * 0.58);
      g.fill();
      g.fillStyle = "#1c4e8a";
      g.fillRect(230, H * 0.575, 270, 5);
    });
    // إسفلت الساحة الخارجية: داكن مع خط إرشاد أصفر يخرج من الباب وحافة بيضاء
    const tarmac = tex(256, 416, (g, W, H) => {
      g.fillStyle = "#2c3238";
      g.fillRect(0, 0, W, H);
      for (let i = 0; i < 2600; i++) {
        const v = 30 + Math.random() * 40;
        g.fillStyle = "rgba(" + v + "," + (v + 4) + "," + (v + 8) + ",.5)";
        g.fillRect(Math.random() * W, Math.random() * H, 2, 2);
      }
      g.fillStyle = "#e0b400";
      g.fillRect(0, H / 2 - 4, W, 8);
      g.fillStyle = "rgba(235,240,245,.8)";
      for (let y = 40; y < H; y += 120) g.fillRect(W * 0.55, y, W * 0.3, 10);
    });
    const glowTex = tex(128, 128, (g, W, H) => {
      const gr = g.createLinearGradient(0, 0, W, 0);
      gr.addColorStop(0, "rgba(255,244,214,.95)");
      gr.addColorStop(1, "rgba(255,244,214,0)");
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
    });
    [-1, 1].forEach((s) => {
      const x = s * 35;
      const g = new THREE.Group();
      S.add(g);
      // إطار الفتحة: قائمان وعتبة علوية مع شريط تحذير أصفر
      [-1, 1].forEach((k) => {
        const j = new THREE.Mesh(new THREE.BoxGeometry(0.75, h + 0.3, 0.3), steel);
        j.position.set(x - s * 0.05, (h + 0.3) / 2, z + k * (w / 2 + 0.15));
        j.castShadow = j.receiveShadow = true;
        g.add(j);
        const st = new THREE.Mesh(new THREE.BoxGeometry(0.78, 1.0, 0.32), yellow);
        st.position.set(x - s * 0.05, 0.5, z + k * (w / 2 + 0.15));
        g.add(st);
      });
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.3, w + 0.6), steel);
      head.position.set(x - s * 0.05, h + 0.15, z);
      g.add(head);
      // اسطوانة اللف أعلى الباب من الداخل
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, w + 0.2, 16), steel);
      drum.rotation.x = Math.PI / 2;
      drum.position.set(x - s * 0.55, h + 0.05, z);
      g.add(drum);
      // الباب نفسه: يتقلص نحو الأعلى عند الفتح
      const shutter = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, h, w),
        new THREE.MeshStandardMaterial({ map: slatTex, roughness: 0.6, metalness: 0.4 }),
      );
      shutter.position.set(x - s * 0.45, h / 2, z);
      shutter.castShadow = shutter.receiveShadow = true;
      g.add(shutter);
      // ضوء الحالة أعلى الباب
      const lampMat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xff3322, emissiveIntensity: 1.6 });
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.3, 0.3), lampMat);
      lamp.position.set(x - s * 0.7, h + 0.6, z + w / 2 - 0.2);
      g.add(lamp);
      // الخارج: أرضية + خلفية بعيدة
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(16, 26), new THREE.MeshStandardMaterial({ map: tarmac, roughness: 0.95 }));
      ground.rotation.x = -Math.PI / 2;
      ground.position.set(x + s * 8.3, 0.001, z);
      ground.receiveShadow = true;
      g.add(ground);
      const backMat = new THREE.MeshBasicMaterial({ map: apron, fog: false, toneMapped: false });
      const back = new THREE.Mesh(new THREE.PlaneGeometry(34, 17), backMat);
      back.position.set(x + s * 16, 8.5 - 2.2, z);
      back.rotation.y = -s * Math.PI / 2;
      g.add(back);
      // ضوء النهار الداخل من الباب على أرضية المستودع
      const glowMat = new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(7, w), glowMat);
      glow.rotation.x = -Math.PI / 2;
      if (s > 0) glow.rotation.z = Math.PI;
      glow.position.set(x - s * 3.8, 0.02, z);
      g.add(glow);
      D.doors.push({ s, x, open: 0, hold: 0, shutter, lampMat, backMat, glowMat, wasOpen: false });
    });
    return true;
  }

  // من يقترب من باب الجهة s؟
  function wanted(s) {
    const near = (x, z) => x * s > 35 - NEAR && Math.abs(z - DOCK.z) < 5.5;
    if (typeof inspector !== "undefined" && inspector.active && inspector.g && inspector.g.visible && near(inspector.x, inspector.z)) return true;
    if (typeof truckState !== "undefined" && truckState.active && typeof gameRules !== "undefined") {
      const p = gameRules.position(truckState);
      if (near(p.x, p.z) || p.x * s > 35) return true;
    }
    const st = window.AmbientStaff && AmbientStaff.state;
    if (st && st.shown && near(st.x, st.z)) return true;
    const rp = window.Reporter && Reporter.state; // «الفتّان» يدخل ويخرج من الباب نفسه
    if (rp && rp.shown && near(rp.x, rp.z)) return true;
    for (const ec of [window.ExtClear && ExtClear.state, window.ExtClear2 && ExtClear2.state]) if (ec && ec.shown && near(ec.x, ec.z)) return true; // عاملا الشحن
    return false;
  }

  function beep() {
    if (typeof actx === "undefined" || !actx || actx.state !== "running") return;
    const out = typeof ambNode !== "undefined" && ambNode ? ambNode.master : null;
    if (!out) return;
    const at = actx.currentTime;
    for (let i = 0; i < 2; i++) {
      const o = actx.createOscillator(),
        g = actx.createGain();
      o.type = "sine";
      o.frequency.value = 880;
      const t = at + i * 0.32;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.07, t + 0.02);
      g.gain.linearRampToValueAtTime(0, t + 0.18);
      o.connect(g);
      g.connect(out);
      o.start(t);
      o.stop(t + 0.2);
      o.onended = () => {
        o.disconnect();
        g.disconnect();
      };
    }
  }

  function update(dt) {
    if (!D.built && !build()) return;
    if (dt <= 0) return;
    const night = window.Ambience && Ambience.state ? Ambience.state.L.night : 0;
    for (const d of D.doors) {
      if (wanted(d.s)) d.hold = HOLD;
      else d.hold = Math.max(0, d.hold - dt);
      const target = d.hold > 0 ? 1 : 0;
      d.open += Math.max(-dt * 1.2, Math.min(dt * 2.6, target - d.open));
      const k = 1 - d.open * 0.94; // يبقى شريط صغير ظاهر من الباب الملفوف
      d.shutter.scale.y = k;
      d.shutter.position.y = DOCK.h - (DOCK.h * k) / 2;
      d.shutter.visible = k > 0.02;
      const isOpen = d.open > 0.5;
      d.lampMat.emissive.setHex(isOpen ? 0x22ff55 : 0xff3322);
      if (isOpen && !d.wasOpen) beep();
      d.wasOpen = isOpen;
      const day = 1 - night * 0.8;
      d.backMat.color.setRGB(day, day, Math.min(1, day + night * 0.25));
      d.glowMat.opacity = 0.32 * d.open * (1 - night * 0.7);
    }
  }

  window.DockDoors = { update, state: D };
})();
