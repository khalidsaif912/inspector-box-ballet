/* ===== نفقا طرفي الحزام =====
   كانت الطرود تظهر فجأة على الحزام في بدايته وتختفي فجأة قبل نهايته.
   الآن في كل طرف نفق مغطى بستارة شرائح PVC:
   - اليسار «وارد — فحص بالأشعة X-RAY»: الطرد يولد داخل النفق (خلف الستارة) ويخرج منها إلى الحزام.
   - اليمين «إلى الطائرة»: الطرد يدخل النفق ويختفي داخله بعد أن تغطيه الستارة.
   الشرائح تنحني بلطف حين يمر طرد ثم تعود، ومصباح النفق الأيسر يومض كلما خرج طرد جديد.
   مرئيات فقط: نقطة ولادة الطرد (x = -22.5) ونقطة نهايته (x = 23.5) لم تتغيرا؛ النفقان مبنيان حولهما.
   game.js يستدعي BeltTunnels.update(dt) كل إطار. */
(function () {
  "use strict";

  const Z = 12; // محور الحزام
  const LEN = 5.8; // طول النفق
  const W = 3.1; // عرضه (يغطي إطار الحزام)
  const H = 2.5; // ارتفاعه
  const MOUTH = { L: -21.6, R: 22.8 }; // فوهة كل نفق نحو الحزام
  const STRIPS = 9;

  const T = { built: false, tunnels: [] };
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
  const sign = (title, sub, bg, fg) =>
    tex(512, 160, (g, w, h) => {
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      g.fillStyle = "rgba(0,0,0,.25)";
      g.fillRect(0, h - 10, w, 10);
      g.fillStyle = fg;
      g.textAlign = "center";
      g.font = "900 64px sans-serif";
      g.fillText(title, w / 2, 78);
      g.font = "800 34px sans-serif";
      g.fillText(sub, w / 2, 130);
    });

  function build() {
    if (T.built || typeof S === "undefined") return false;
    T.built = true;
    const body = new THREE.MeshStandardMaterial({ color: 0x324454, roughness: 0.45, metalness: 0.45 });
    const trim = new THREE.MeshStandardMaterial({ color: 0xe0a100, roughness: 0.4, metalness: 0.4 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x0b0f13, roughness: 0.9 });
    const stripMat = new THREE.MeshStandardMaterial({ color: 0x9fd3ea, roughness: 0.25, metalness: 0.05, transparent: true, opacity: 0.78, side: THREE.DoubleSide });
    const box = (w, h, d, mat, x, y, z, parent) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = true;
      parent.add(m);
      return m;
    };
    [
      { side: -1, mouth: MOUTH.L, label: sign("X-RAY ✓", "وارد · INBOUND", "#1c4e8a", "#fff") },
      { side: 1, mouth: MOUTH.R, label: sign("✈ إلى الطائرة", "TO AIRCRAFT", "#1f6b45", "#fff") },
    ].forEach(({ side, mouth, label }) => {
      const g = new THREE.Group();
      const cx = mouth + side * (LEN / 2); // مركز النفق (خارج الحزام)
      g.position.set(cx, 0, Z);
      S.add(g);
      // جداران جانبيان + سقف + جدار خلفي، وظلام داخلي حتى لا يُرى ما وراء الستارة
      [-1, 1].forEach((k) => box(LEN, H, 0.18, body, 0, H / 2, k * (W / 2), g));
      box(LEN + 0.2, 0.22, W + 0.25, body, 0, H + 0.11, 0, g);
      box(0.2, H, W, body, side * (LEN / 2), H / 2, 0, g);
      box(LEN - 0.3, 0.04, W - 0.3, dark, 0, H - 0.05, 0, g); // باطن السقف
      // إطار الفوهة الأصفر
      const mx = -side * (LEN / 2);
      [-1, 1].forEach((k) => box(0.22, H, 0.22, trim, mx, H / 2, k * (W / 2 - 0.02), g));
      box(0.22, 0.28, W + 0.1, trim, mx, H - 0.05, 0, g);
      // لافتة على الواجهة المواجهة للكاميرا وأخرى أعلى السقف
      const lab = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.06), new THREE.MeshStandardMaterial({ map: label, roughness: 0.6 }));
      lab.position.set(0, H * 0.58, W / 2 + 0.1);
      g.add(lab);
      const top = lab.clone();
      top.rotation.x = -Math.PI / 2;
      top.position.set(0, H + 0.23, 0);
      g.add(top);
      // مصباح فوق الفوهة
      const lampMat = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: side < 0 ? 0x2bff6a : 0xffb300, emissiveIntensity: 0.4 });
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.22, 14), lampMat);
      lamp.position.set(mx, H + 0.34, W / 2 - 0.35);
      g.add(lamp);
      // ستارة الشرائح: كل شريحة معلّقة من أعلى الفوهة فتدور حول حافتها العليا
      const strips = [];
      const sw = (W - 0.4) / STRIPS;
      for (let i = 0; i < STRIPS; i++) {
        const pivot = new THREE.Group();
        const z = -W / 2 + 0.2 + sw * (i + 0.5);
        pivot.position.set(mx + side * 0.06, H - 0.2, z);
        const m = new THREE.Mesh(new THREE.PlaneGeometry(sw * 1.08, H - 0.95), stripMat);
        m.rotation.y = Math.PI / 2;
        m.position.y = -(H - 0.95) / 2;
        pivot.add(m);
        g.add(pivot);
        strips.push({ pivot, z: Z + z, a: 0 });
      }
      T.tunnels.push({ side, mouth, strips, lampMat, flash: 0, seen: new WeakSet() });
    });
    return true;
  }

  function update(dt) {
    if (!T.built && !build()) return;
    if (dt <= 0 || typeof items === "undefined") return;
    for (const t of T.tunnels) {
      // الشرائح القريبة من طرد عند الفوهة تنحني في اتجاه حركة الحزام (+x)
      for (const s of t.strips) {
        let push = 0;
        for (const it of items) {
          if (it.st !== "belt") continue;
          const p = it.m.position;
          const dx = p.x - t.mouth; // الطرد عند الفوهة: |dx| أقل من نصف عرضه تقريباً
          if (Math.abs(dx) > 1.0 || Math.abs(p.z - s.z) > 0.95) continue;
          push = Math.max(push, 1 - Math.abs(dx) / 1.0);
        }
        const target = push * 0.95;
        s.a += (target - s.a) * Math.min(1, dt * (target > s.a ? 14 : 4));
        s.pivot.rotation.z = s.a; // الدوران حول z يدفع أسفل الشريحة نحو +x (اتجاه الحزام)
      }
      // ومضة مصباح النفق الأيسر عند خروج طرد جديد من الستارة
      if (t.side < 0) {
        for (const it of items) {
          if (it.st === "belt" && it.m.position.x > t.mouth && !t.seen.has(it)) {
            t.seen.add(it);
            t.flash = 1;
          }
        }
      } else {
        for (const it of items) if (it.st === "belt" && it.m.position.x > t.mouth - 1 && !t.seen.has(it)) {
          t.seen.add(it);
          t.flash = 1;
        }
      }
      t.flash = Math.max(0, t.flash - dt * 1.6);
      t.lampMat.emissiveIntensity = 0.4 + 2.4 * t.flash;
    }
  }

  window.BeltTunnels = { update, state: T };
})();
