/* ===== «اكتشف المخالفة» =====
   كل 45–60 ثانية تظهر مخالفة سلامة واحدة داخل المشهد قرب اللاعب، مدمجة في المستودع بلا علامات واضحة:
   تكديس مائل، طرد مقلوب، بقعة زيت، طفاية محجوبة، طرد خطر يسرّب، عائق في ممر المشاة.
   اللاعب ينقر/يلمس المخالفة خلال 20 ثانية: +50 نقطة ورسالة تعليمية. إن فاتته: −20 ونعرض ما كانت.
   النقر في مكان خاطئ لا يُعاقب. شارة أعلى الشاشة تقول إن هناك مخالفة وكم بقي، دون أن تكشف مكانها،
   وبعد منتصف المدة تظهر حلقة خافتة على الأرض كتلميح.

   «جولة التفتيش» (2026-12-07): في بداية كل وردية يقف الحزام وتتجمد ساعة الوردية، وتتوزع SWEEP.N مخالفات
   عشوائية مختلفة في أنحاء المستودع. اللاعب يبحث عنها خلال SWEEP.DUR ثانية: +50 لكل مخالفة، و+SWEEP.ALL إن وجدها
   كلها (ويبدأ الحزام فوراً)، و−SWEEP.MISS لكل مخالفة فاتته. زر «شغّل الحزام» يتخطى الجولة بلا خصم.
   game.js يقرأ Hazards.sweeping فيوقف الحزام والطرود والساعة والأحداث.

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
    /* ---------- ملصقات ولوحات المخالفات الجديدة (مرسومة على Canvas بلا ملفات صور) ---------- */
    const FONT = '"Cairo","Segoe UI",sans-serif';
    // معيّن مادة خطرة: مربع مائل بإطار داخلي، رمز في الأعلى ورقم الفئة في الزاوية السفلى
    const diamond = (g, cx, cy, s, bg, ink, num, icon) => {
      g.save();
      g.translate(cx, cy);
      g.save();
      g.rotate(Math.PI / 4);
      g.fillStyle = bg;
      g.fillRect(-s, -s, 2 * s, 2 * s);
      g.strokeStyle = ink;
      g.lineWidth = 4;
      g.strokeRect(-s + 7, -s + 7, 2 * s - 14, 2 * s - 14);
      g.restore();
      g.fillStyle = ink;
      g.strokeStyle = ink;
      if (icon) icon(g, s);
      g.font = "900 " + Math.round(s * 0.42) + "px sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(num, 0, s * 0.95);
      g.restore();
    };
    const flame = (g, s, k = 1, dy = 0) => {
      g.beginPath();
      g.moveTo(0, dy - s * 0.95 * k);
      g.bezierCurveTo(s * 0.5 * k, dy - s * 0.4 * k, s * 0.42 * k, dy + s * 0.05 * k, 0, dy + s * 0.32 * k);
      g.bezierCurveTo(-s * 0.42 * k, dy + s * 0.05 * k, -s * 0.5 * k, dy - s * 0.4 * k, 0, dy - s * 0.95 * k);
      g.fill();
    };
    const labelTex = (draw) => tex(256, 256, (g, w, h) => {
      card(g, w, h);
      draw(g, w, h);
    });
    const flamTex = labelTex((g, w, h) => diamond(g, w / 2, h / 2, 74, "#d32f2f", "#111", "3", (c, s) => flame(c, s, 0.9, -s * 0.05)));
    const oxiTex = labelTex((g, w, h) =>
      diamond(g, w / 2, h / 2, 74, "#ffd600", "#111", "5.1", (c, s) => {
        flame(c, s, 0.6, -s * 0.45);
        c.lineWidth = 7;
        c.beginPath();
        c.arc(0, s * 0.12, s * 0.26, 0, Math.PI * 2);
        c.stroke();
      }),
    );
    // الفئة 9 لبطاريات الليثيوم: خطوط عمودية في النصف العلوي وبطارية في النصف السفلي
    const lithTex = labelTex((g, w, h) => {
      diamond(g, w / 2, h / 2, 74, "#fff", "#111", "9", (c, s) => {
        c.save();
        c.beginPath();
        c.rotate(Math.PI / 4);
        c.rect(-s + 7, -s + 7, 2 * s - 14, 2 * s - 14);
        c.restore();
        c.clip();
        for (let i = -3; i <= 3; i++) c.fillRect(i * s * 0.2 - s * 0.05, -s * 1.4, s * 0.1, s * 1.25);
      });
      g.fillStyle = "#111";
      g.fillRect(w / 2 - 34, h / 2 + 8, 60, 26);
      g.fillRect(w / 2 + 26, h / 2 + 15, 8, 12);
      g.fillStyle = "rgba(25,15,5,.6)"; // انبعاج وحرق
      g.beginPath();
      g.ellipse(w * 0.72, h * 0.25, 46, 30, -0.4, 0, Math.PI * 2);
      g.fill();
    });
    // ملصق ممزق: نصف معيّن فقط وحافة مسننة، ولا يُقرأ رقم الفئة
    const tornTex = labelTex((g, w, h) => {
      g.save();
      g.beginPath();
      g.moveTo(40, 256);
      for (let i = 0; i <= 10; i++) g.lineTo(40 + i * 18, 150 - ((i * 37) % 23) - i * 6);
      g.lineTo(256, 256);
      g.closePath();
      g.clip();
      diamond(g, w / 2, h / 2, 74, "#ff8a00", "#111", "?", null);
      g.restore();
      g.fillStyle = "#111";
      g.font = "900 26px sans-serif";
      g.fillText("UN 3", 40, 70);
      g.fillStyle = "#a37a4f";
      g.fillRect(96, 46, 70, 34); // مكان الرقم ممزق
    });
    // «طائرة شحن فقط» (CAO): ملصق برتقالي
    const caoTex = labelTex((g, w, h) => {
      g.fillStyle = "#f7941d";
      g.fillRect(24, 52, w - 48, h - 104);
      g.strokeStyle = "#111";
      g.lineWidth = 5;
      g.strokeRect(30, 58, w - 60, h - 116);
      g.fillStyle = "#111";
      g.textAlign = "center";
      g.font = "900 30px sans-serif";
      g.fillText("CARGO", w / 2, 112);
      g.fillText("AIRCRAFT", w / 2, 146);
      g.fillText("ONLY", w / 2, 180);
      g.font = "800 13px sans-serif";
      g.fillText("FORBIDDEN IN PASSENGER AIRCRAFT", w / 2, 198);
    });
    const signTex = (bg, fg, lines, ww = 512, hh = 256) =>
      tex(ww, hh, (g, w, h) => {
        g.fillStyle = bg;
        g.fillRect(0, 0, w, h);
        g.strokeStyle = fg;
        g.lineWidth = 10;
        g.strokeRect(12, 12, w - 24, h - 24);
        g.fillStyle = fg;
        g.textAlign = "center";
        g.textBaseline = "middle";
        lines.forEach(([t, px, y]) => {
          g.font = "900 " + px + "px " + FONT;
          g.fillText(t, w / 2, h * y);
        });
      });
    const paxTex = signTex("#1565c0", "#fff", [["✈ رحلة ركاب", 66, 0.38], ["PASSENGER FLIGHT", 44, 0.74]]);
    // لافتة المخرج: رجل يركض نحو الباب
    const exitTex = tex(512, 192, (g, w, h) => {
      g.fillStyle = "#0b8a3e";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#fff";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.font = "900 58px " + FONT;
      g.fillText("مخرج طوارئ", w * 0.6, h * 0.36);
      g.font = "900 50px sans-serif";
      g.fillText("EXIT", w * 0.6, h * 0.76);
      g.fillRect(28, 30, 96, 132);
      g.fillStyle = "#0b8a3e";
      g.beginPath();
      g.arc(84, 58, 12, 0, Math.PI * 2);
      g.fill();
      g.lineWidth = 12;
      g.lineCap = "round";
      g.strokeStyle = "#0b8a3e";
      g.beginPath();
      g.moveTo(80, 74);
      g.lineTo(70, 112);
      g.lineTo(90, 140);
      g.moveTo(70, 112);
      g.lineTo(48, 140);
      g.moveTo(52, 88);
      g.lineTo(80, 80);
      g.lineTo(104, 96);
      g.stroke();
    });
    // لوحة الكهرباء: الباب من الخارج (مثلث تحذير) ومن الداخل (قواطع وأسلاك)
    const panelOutTex = tex(256, 320, (g, w, h) => {
      g.fillStyle = "#8d969e";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#ffd600";
      g.beginPath();
      g.moveTo(w / 2, 70);
      g.lineTo(w / 2 + 70, 190);
      g.lineTo(w / 2 - 70, 190);
      g.closePath();
      g.fill();
      g.strokeStyle = "#111";
      g.lineWidth = 8;
      g.stroke();
      g.fillStyle = "#111";
      g.beginPath();
      g.moveTo(w / 2 + 8, 100);
      g.lineTo(w / 2 - 16, 150);
      g.lineTo(w / 2 + 2, 150);
      g.lineTo(w / 2 - 8, 180);
      g.lineTo(w / 2 + 18, 130);
      g.lineTo(w / 2, 130);
      g.closePath();
      g.fill();
      g.font = "900 30px " + FONT;
      g.textAlign = "center";
      g.fillText("خطر كهرباء", w / 2, 240);
    });
    const panelInTex = tex(256, 320, (g, w, h) => {
      g.fillStyle = "#2b3036";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#cfd8dc";
      g.fillRect(14, 14, w - 28, h - 28);
      const cols = ["#e53935", "#1e88e5", "#fdd835", "#43a047"];
      for (let r = 0; r < 3; r++)
        for (let i = 0; i < 6; i++) {
          g.fillStyle = "#37474f";
          g.fillRect(30 + i * 34, 40 + r * 84, 26, 56);
          g.fillStyle = cols[(i + r) % 4];
          g.fillRect(36 + i * 34, 50 + r * 84, 14, 16);
        }
      g.lineWidth = 5;
      ["#e53935", "#111", "#1e88e5"].forEach((c, i) => {
        g.strokeStyle = c;
        g.beginPath();
        g.moveTo(50 + i * 60, 290);
        g.bezierCurveTo(70 + i * 40, 240, 20 + i * 70, 220, 60 + i * 50, 300);
        g.stroke();
      });
    });
    // شبكة المدفأة المتوهجة
    const grilleTex = tex(128, 160, (g, w, h) => {
      g.fillStyle = "#1a1a1a";
      g.fillRect(0, 0, w, h);
      for (let y = 18; y < h - 10; y += 14) {
        const gr = g.createLinearGradient(0, y, 0, y + 8);
        gr.addColorStop(0, "#ffb74d");
        gr.addColorStop(1, "#ff3d00");
        g.fillStyle = gr;
        g.fillRect(14, y, w - 28, 8);
      }
    });
    // سترة عاكسة مفرودة على الأرض (خلفية شفافة)
    const vestTex = tex(256, 256, (g, w, h) => {
      g.beginPath();
      g.moveTo(60, 40);
      g.lineTo(104, 40);
      g.lineTo(128, 110);
      g.lineTo(152, 40);
      g.lineTo(196, 40);
      g.lineTo(206, 96);
      g.lineTo(232, 110);
      g.lineTo(226, 226);
      g.lineTo(30, 226);
      g.lineTo(24, 110);
      g.lineTo(50, 96);
      g.closePath();
      g.fillStyle = "#c6ff00";
      g.fill();
      g.save();
      g.clip();
      g.fillStyle = "#cfd8dc";
      g.fillRect(0, 150, w, 16);
      g.fillRect(0, 186, w, 16);
      g.restore();
      g.strokeStyle = "rgba(0,0,0,.35)";
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(128, 110);
      g.lineTo(128, 226);
      g.stroke();
    });
    // شبكة تثبيت الحمولة (خيوط داكنة على خلفية شفافة)
    const netTex = tex(128, 128, (g, w, h) => {
      g.strokeStyle = "#2f4a2a";
      g.lineWidth = 4;
      for (let i = -128; i < 256; i += 22) {
        g.beginPath();
        g.moveTo(i, 0);
        g.lineTo(i + 128, h);
        g.moveTo(i + 128, 0);
        g.lineTo(i, h);
        g.stroke();
      }
    });
    netTex.wrapS = netTex.wrapT = THREE.RepeatWrapping;
    netTex.repeat.set(1.6, 1.6);
    // داخل وحدة التبريد: رفوف وطرود وضوء بارد
    const reeferInTex = tex(256, 384, (g, w, h) => {
      g.fillStyle = "#cfe9ff";
      g.fillRect(0, 0, w, h);
      for (let r = 0; r < 3; r++) {
        g.fillStyle = "#90a4ae";
        g.fillRect(0, 110 + r * 110, w, 8);
        for (let i = 0; i < 3; i++) {
          g.fillStyle = i % 2 ? "#b0896a" : "#f5f5f5";
          g.fillRect(18 + i * 78, 50 + r * 110, 62, 60);
          g.fillStyle = "#1e88e5";
          g.fillRect(30 + i * 78, 66 + r * 110, 36, 10);
        }
      }
    });
    const reeferTex = signTex("#eceff1", "#1565c0", [["❄ تبريد 2–8°C", 60, 0.38], ["REEFER · KEEP CLOSED", 40, 0.74]]);
    const tempTex = tex(256, 96, (g, w, h) => {
      g.fillStyle = "#111";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#ff3d3d";
      g.font = "900 64px ui-monospace,Consolas,monospace";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("+14°C", w / 2, h / 2 + 2);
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
      flam: std({ map: flamTex }),
      oxi: std({ map: oxiTex }),
      lith: std({ map: lithTex }),
      torn: std({ map: tornTex }),
      cao: std({ map: caoTex }),
      pax: std({ map: paxTex }),
      exit: std({ map: exitTex, emissive: 0xffffff, emissiveMap: exitTex, emissiveIntensity: 0.55 }),
      panelOut: std({ map: panelOutTex, roughness: 0.5, metalness: 0.3 }),
      panelIn: std({ map: panelInTex, roughness: 0.6 }),
      grille: std({ map: grilleTex, emissive: 0xff5a1a, emissiveMap: grilleTex, emissiveIntensity: 1.3 }),
      vest: std({ map: vestTex, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.7 }),
      net: std({ map: netTex, color: 0x8bc34a, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide }),
      reeferIn: std({ map: reeferInTex, emissive: 0x9fd4ff, emissiveMap: reeferInTex, emissiveIntensity: 0.35 }),
      reefer: std({ map: reeferTex, roughness: 0.45 }),
      temp: std({ map: tempTex, emissive: 0xffffff, emissiveMap: tempTex, emissiveIntensity: 0.8 }),
      metal: std({ color: 0x8a939c, roughness: 0.4, metalness: 0.7 }),
      glove: std({ color: 0x5d6d7e, roughness: 0.9 }),
      dark: std({ color: 0x23272c, roughness: 0.6, metalness: 0.2 }),
      yellow: std({ color: 0xf2a900, roughness: 0.45, metalness: 0.2 }),
      orange: std({ color: 0xe65100, roughness: 0.5, metalness: 0.15 }),
      door: std({ color: 0x5d7a68, roughness: 0.5, metalness: 0.3 }),
      helmet: std({ color: 0xffd200, roughness: 0.35 }),
      alu: std({ color: 0xb8c0c8, roughness: 0.35, metalness: 0.8 }),
      white: std({ color: 0xeef2f5, roughness: 0.45 }),
      cable: std({ color: 0xff6d00, roughness: 0.55 }),
      blade: std({ color: 0xe3eaf0, roughness: 0.15, metalness: 0.95 }),
      card: std({ color: 0xb08a5c, roughness: 0.95 }),
      mist: new THREE.MeshBasicMaterial({ color: 0xe8f6ff, transparent: true, opacity: 0.3, depthWrite: false }),
      scorch: new THREE.MeshStandardMaterial({ map: blot("28,24,20"), transparent: true, opacity: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }),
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

  // صندوق بملصق على وجهه الأمامي (+z، المواجه للكاميرا) وعلى سطحه
  const lbl = (m) => {
    const b = mats().box;
    return [b, b, m, b, m, b];
  };
  const wheel = (r, w, x, y, z, parent) => {
    const m = mesh(new THREE.CylinderGeometry(r, r, w, 14), mats().dark, x, y, z, parent);
    m.rotation.z = Math.PI / 2;
    return m;
  };
  /* أماكن ثابتة على الجدران والأعمدة (المحور المحلي +z يتجه إلى داخل المستودع):
     الجداران الجانبيان في المقاطع الخالية بين المنصات والأبواب، وواجهة العمود x = 24 */
  /* أماكن غير مألوفة يقلّ المرور بها أو تقع خارج الكادر المعتاد (الكاميرا خلف اللاعب وتنظر إلى الأمام):
     الزاويتان الخلفيتان خلف الحاويات، الفراغ بين FOD ولوحة الفرز، وحافة الحزام الأمامية التي تقع خلف الكاميرا */
  const HIDDEN_SPOTS = [
    { id: "h-backR", x: 29.5, z: -9.2 },
    { id: "h-backR2", x: 23.2, z: -8.6 },
    { id: "h-gapFod", x: 5.4, z: -7.6 },
    { id: "h-belt0", x: -18.5, z: 9.3 },
    { id: "h-frontL2", x: -24.6, z: 8.4 },
    { id: "h-belt1", x: -12.5, z: 9.3 },
    { id: "h-belt2", x: 2.5, z: 9.3 },
    { id: "h-belt3", x: 15.5, z: 9.3 },
    { id: "h-frontR", x: 20.2, z: 8.4 },
  ];
  /* المواد الخطرة المتعارضة تُخفى داخل إحدى حاويات المواد الخطرة الثلاث (حيث «يُتوقع» وجودها فلا تلفت النظر)،
     أو في منطقة التجمع — لا على منصة ظاهرة وسط الأرض */
  const DG_ZONES = [{ id: "dg1", x: 9.5 }, { id: "dg2", x: 14.1 }, { id: "dg3", x: 18.7 }];
  const MUSTER = { id: "muster", x: 31, z: 3.2 };
  function dgSpot(used) {
    const opts = DG_ZONES.filter((d) => !used.has(d.id)).map((d) => ({ id: d.id, x: d.x + rnd(-1.1, 1.1), z: rnd(-10.1, -7.6), ry: rnd(-0.25, 0.25) }));
    if (!used.has(MUSTER.id)) opts.push({ id: MUSTER.id, x: MUSTER.x + rnd(-0.9, 0.9), z: MUSTER.z + rnd(-0.7, 0.7), ry: rnd(-0.4, 0.4) });
    return opts.length ? opts[Math.floor(Math.random() * opts.length)] : null;
  }
  /* قفص الحيوانات الحية في مكان خاطئ: أمام حاويات المواد الخطرة أو في ممر الرافعة */
  function aviSpot() {
    return Math.random() < 0.5 ? { x: rnd(9, 19), z: rnd(-4.9, -4.3), ry: rnd(-0.3, 0.3) } : null;
  }
  const HIDE_CHANCE = 0.6; // للأنواع القابلة للإخفاء (hide: true): نسبة ظهورها في مكان غير مألوف
  const WALL_SPOTS = [
    { id: "R", x: 34.68, z: 1.5, ry: -Math.PI / 2, wall: true },
    { id: "L", x: -34.68, z: 0.5, ry: Math.PI / 2, wall: true },
    { id: "C24", x: 24, z: -12.05, ry: 0, wall: false },
  ];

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
      hide: true,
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
      hide: true,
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

    /* ===== مخالفات جديدة (2026-12-07): مواد خطرة · معدات · طوارئ · سلامة شخصية · تبريد ===== */
    dgmix: {
      fix: "move",
      ar: "مواد خطرة متعارضة متلاصقة: سائل قابل للاشتعال (الفئة 3) بجانب مادة مؤكسدة (5.1). المؤكسد يغذّي النار، فيجب فصلهما حسب جدول الفصل.",
      en: "Incompatible dangerous goods side by side: a flammable liquid (Class 3) next to an oxidiser (5.1). The oxidiser feeds a fire, so segregate them per the chart.",
      short: ["مواد خطرة متعارضة", "Incompatible DG"],
      lane: "dg",
      build(g) {
        const M = mats();
        // طردان عاديان متلاصقان على الأرض كأي تخزين — لا منصة ولا ما يلفت النظر؛ الخطأ في الملصقين فقط
        mesh(BOX(), lbl(M.flam), -0.34, 0.25, 0, g).rotation.y = 0.05;
        mesh(BOX(), lbl(M.oxi), 0.34, 0.25, 0.03, g).rotation.y = -0.06;
        return 1.1;
      },
    },
    nolabel: {
      hide: true,
      fix: "move",
      ar: "طرد مواد خطرة بملصق ممزق لا يُقرأ: لا يُعرف محتواه ولا خطره. أوقفه حتى يعيد الشاحن تعريفه ووسمه.",
      en: "Dangerous-goods parcel with a torn, unreadable label: nobody knows what it holds or how it's dangerous. Hold it until the shipper re-marks and re-labels it.",
      short: ["ملصق خطر ممزق", "Torn DG label"],
      build(g) {
        const M = mats();
        const m = mesh(new THREE.BoxGeometry(0.8, 0.62, 0.66), lbl(M.torn), 0, 0.31, 0, g);
        m.rotation.y = 0.15;
        mesh(BOX(), M.box, 0.85, 0.25, -0.2, g).rotation.y = -0.3;
        const scrap = floorDecal(M.torn, 0.26, 0.26, g);
        scrap.position.set(-0.6, 0.014, 0.55);
        return 1.1;
      },
    },
    lithium: {
      fix: "move",
      ar: "صندوق بطاريات ليثيوم تالف ومنبعج: خطر اشتعال ذاتي (انفلات حراري). اعزله بعيداً عن الطرود الأخرى وأبلغ المشرف فوراً.",
      en: "Damaged, dented lithium battery box: risk of self-ignition (thermal runaway). Isolate it away from other cargo and tell the supervisor now.",
      short: ["بطاريات ليثيوم تالفة", "Damaged lithium batteries"],
      build(g) {
        const M = mats();
        floorDecal(M.scorch, 1.3, 1.1, g);
        const m = mesh(new THREE.BoxGeometry(0.72, 0.56, 0.6), lbl(M.lith), 0, 0.22, 0, g);
        m.scale.y = 0.78;
        m.rotation.set(0.06, 0.32, -0.1);
        mesh(BOX(), M.box, -0.8, 0.25, -0.15, g).rotation.y = 0.2;
        return 1.2;
      },
    },
    caopax: {
      fix: "move",
      ar: "طرد «طائرة شحن فقط» (CAO) في شحنة رحلة ركاب: تحميله على طائرة ركاب مخالفة خطيرة. أعده إلى شحنات طائرات الشحن.",
      en: "A Cargo Aircraft Only (CAO) parcel in a passenger-flight build-up: loading it on a passenger aircraft is a serious violation. Move it back to the freighter cargo.",
      short: ["CAO مع رحلة ركاب", "CAO on a passenger flight"],
      build(g) {
        const M = mats();
        palletBase(g);
        mesh(BOX(), M.box, -0.35, 0.43, -0.25, g);
        mesh(BOX(), M.box, 0.35, 0.43, -0.25, g);
        mesh(BOX(), lbl(M.cao), 0.05, 0.43, 0.3, g).rotation.y = 0.08;
        mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.6, 8), M.metal, 0.95, 0.8, -0.45, g);
        mesh(new THREE.BoxGeometry(0.8, 0.42, 0.03), [M.metal, M.metal, M.metal, M.metal, M.pax, M.metal], 0.95, 1.75, -0.42, g);
        return 1.4;
      },
    },
    forks: {
      fix: "auto",
      ar: "رافعة شوكية متوقفة والشوكتان مرفوعتان: قد يصطدم بهما أحد أو تسقطان. عند الوقوف تُنزل الشوكتان إلى الأرض ويُطفأ المحرك.",
      en: "Parked forklift with its forks raised: people can walk into them or they can drop. When parked, lower the forks to the floor and switch off.",
      short: ["شوكتان مرفوعتان", "Forks left raised"],
      lane: "fork",
      build(g) {
        const M = mats();
        const f = new THREE.Group();
        f.rotation.y = (Math.random() < 0.5 ? 1 : -1) * Math.PI / 2; // جانبية للكاميرا: الشوكتان المرفوعتان تُريان بوضوح
        g.add(f);
        mesh(new THREE.BoxGeometry(1.2, 0.8, 1.9), M.yellow, 0, 0.7, -0.1, f);
        mesh(new THREE.BoxGeometry(1.2, 0.6, 0.45), M.dark, 0, 0.75, -1.2, f);
        mesh(new THREE.BoxGeometry(0.55, 0.14, 0.5), M.dark, 0, 1.2, -0.4, f);
        for (const [x, z] of [[-0.55, -0.9], [0.55, -0.9], [-0.55, 0.55], [0.55, 0.55]]) mesh(new THREE.BoxGeometry(0.07, 1.25, 0.07), M.dark, x, 1.72, z, f);
        mesh(new THREE.BoxGeometry(1.22, 0.06, 1.55), M.dark, 0, 2.36, -0.17, f);
        for (const x of [-0.42, 0.42]) mesh(new THREE.BoxGeometry(0.1, 2.7, 0.12), M.dark, x, 1.35, 0.95, f);
        mesh(new THREE.BoxGeometry(0.95, 0.42, 0.08), M.dark, 0, 1.78, 1.06, f);
        for (const x of [-0.3, 0.3]) mesh(new THREE.BoxGeometry(0.12, 0.05, 1.15), M.metal, x, 1.6, 1.66, f);
        for (const [x, z] of [[-0.64, 0.55], [0.64, 0.55], [-0.64, -0.9], [0.64, -0.9]]) wheel(0.3, 0.22, x, 0.3, z, f);
        return 2.1;
      },
    },
    brokenpallet: {
      hide: true,
      fix: "move",
      ar: "منصة خشبية مكسورة تحت حمولة: الألواح المحطمة قد تنهار أثناء الرفع. انقل الحمولة إلى منصة سليمة وأخرج المكسورة من الخدمة.",
      en: "Broken wooden pallet under a load: the snapped boards can give way when lifted. Move the load to a sound pallet and take the broken one out of service.",
      short: ["منصة مكسورة", "Broken pallet"],
      build(g) {
        const M = mats();
        [-0.48, 0, 0.48].forEach((o) => mesh(new THREE.BoxGeometry(1.5, 0.12, 0.18), M.pallet, 0, 0.06, o, g));
        // الحمولة على النصف الأيسر، والنصف الأيمن ظاهر: لوح مفقود ولوحان مكسوران يبرزان للأعلى
        for (let i = 0; i < 7; i++) {
          const x = -0.66 + i * 0.22;
          if (i === 4) continue; // لوح مفقود
          if (i === 3 || i === 5) {
            const k = i === 3 ? 1 : -1;
            mesh(new THREE.BoxGeometry(0.16, 0.05, 0.62), M.pallet, x, 0.2, -0.3, g).rotation.set(-0.5 * k, 0, 0.1 * k);
            mesh(new THREE.BoxGeometry(0.16, 0.05, 0.58), M.pallet, x + 0.02, 0.2, 0.33, g).rotation.set(0.55 * k, 0, -0.08 * k);
            continue;
          }
          mesh(new THREE.BoxGeometry(0.16, 0.05, 1.2), M.pallet, x, 0.15, 0, g);
        }
        mesh(BOX(), M.box, -0.4, 0.43, 0, g);
        const b = mesh(BOX(), M.box, -0.36, 0.93, 0.04, g);
        b.rotation.set(0.05, 0.1, -0.12);
        mesh(new THREE.BoxGeometry(0.3, 0.04, 0.08), M.pallet, 0.95, 0.02, 0.6, g).rotation.y = 0.7;
        mesh(new THREE.BoxGeometry(0.22, 0.04, 0.07), M.pallet, 0.8, 0.02, 0.85, g).rotation.y = -0.4;
        return 1.3;
      },
    },
    nonet: {
      fix: "auto",
      ar: "منصة طائرة (ULD) محمّلة بلا شبكة تثبيت: الحمولة ستنزلق أثناء الإقلاع والهبوط. تُشدّ الشبكة وتُربط قبل نقلها إلى الطائرة.",
      en: "Aircraft pallet (ULD) loaded with no restraint net: the cargo will shift on take-off and landing. Net and strap it before it goes to the aircraft.",
      short: ["ULD بلا شبكة", "ULD without a net"],
      build(g) {
        const M = mats();
        mesh(new THREE.BoxGeometry(2.4, 0.06, 1.8), M.alu, 0, 0.05, 0, g);
        for (const x of [-0.75, 0, 0.75]) for (const z of [-0.35, 0.35]) mesh(BOX(), M.box, x, 0.33, z, g);
        mesh(BOX(), M.box, -0.6, 0.83, -0.1, g).rotation.y = 0.12;
        const t = mesh(BOX(), M.box, 0.55, 0.85, 0.25, g);
        t.rotation.set(0, -0.2, -0.14);
        t.position.x += 0.18; // صندوق علوي انزلق نحو الحافة
        // الشبكة مكوّمة على الأرض بجانب المنصة وطرفها متدلٍّ من الحافة
        for (const [x, z, sx, sz] of [[1.65, 0.35, 1.1, 0.8], [1.95, -0.25, 0.8, 0.7], [1.4, -0.45, 0.7, 0.6]]) {
          const heap = mesh(new THREE.SphereGeometry(0.42, 14, 8), M.net, x, 0.08, z, g);
          heap.scale.set(sx, 0.32, sz);
        }
        const drape = mesh(new THREE.PlaneGeometry(0.9, 0.5), M.net, 1.24, 0.3, 0.1, g);
        drape.rotation.set(0, Math.PI / 2, 0.5);
        return 1.8;
      },
    },
    jack: {
      hide: true,
      fix: "auto",
      ar: "رافعة منصات يدوية متروكة في ممر المشاة: خطر تعثّر، ويضطر الناس للالتفاف إلى مسار الرافعة. أعدها إلى مكان الوقوف المخصص.",
      en: "Pallet jack left in the pedestrian walkway: a trip hazard that pushes people into the forklift route. Return it to its parking bay.",
      short: ["رافعة يدوية في الممر", "Pallet jack in the walkway"],
      lane: "zebra",
      build(g) {
        const M = mats();
        for (const x of [-0.27, 0.27]) mesh(new THREE.BoxGeometry(0.17, 0.08, 1.15), M.orange, x, 0.06, 0.15, g);
        mesh(new THREE.BoxGeometry(0.72, 0.24, 0.24), M.orange, 0, 0.15, -0.52, g);
        mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.42, 12), M.metal, 0, 0.45, -0.58, g);
        const h = mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.15, 8), M.dark, 0, 1.05, -0.78, g);
        h.rotation.x = -0.35;
        mesh(new THREE.TorusGeometry(0.13, 0.026, 6, 16), M.dark, 0, 1.64, -0.99, g);
        wheel(0.1, 0.12, -0.2, 0.1, -0.52, g);
        wheel(0.1, 0.12, 0.2, 0.1, -0.52, g);
        return 1.1;
      },
    },
    exit: {
      fix: "auto",
      ar: "مخرج طوارئ مسدود بالصناديق: يجب أن يبقى باب المخرج والطريق إليه خاليين دائماً للإخلاء السريع.",
      en: "Emergency exit blocked by boxes: the exit door and the way to it must always stay clear for a fast evacuation.",
      short: ["مخرج طوارئ مسدود", "Blocked emergency exit"],
      lane: "wall",
      walls: ["R", "L"],
      build(g) {
        const M = mats();
        for (const x of [-0.7, 0.7]) mesh(new THREE.BoxGeometry(0.12, 2.36, 0.14), M.dark, x, 1.18, 0.07, g);
        mesh(new THREE.BoxGeometry(1.52, 0.14, 0.14), M.dark, 0, 2.42, 0.07, g);
        mesh(new THREE.BoxGeometry(1.28, 2.25, 0.05), M.door, 0, 1.13, 0.04, g);
        mesh(new THREE.BoxGeometry(1.02, 0.07, 0.07), M.metal, 0, 1.0, 0.1, g);
        // لافتة فوق الباب، وأخرى عمودية على الجدار تُقرأ من الممر
        mesh(new THREE.BoxGeometry(1.0, 0.38, 0.04), [M.dark, M.dark, M.dark, M.dark, M.exit, M.dark], 0, 2.78, 0.04, g);
        mesh(new THREE.BoxGeometry(0.04, 0.36, 0.95), [M.exit, M.exit, M.dark, M.dark, M.dark, M.dark], 0.75, 2.95, 0.55, g);
        const p = new THREE.Group();
        p.position.set(0.05, 0, 1.0);
        g.add(p);
        palletBase(p);
        mesh(BOX(), M.box, -0.35, 0.43, -0.2, p);
        mesh(BOX(), M.box, 0.35, 0.43, 0.2, p);
        mesh(BOX(), M.box, 0, 0.93, 0, p).rotation.y = 0.2;
        return 1.7;
      },
    },
    panel: {
      fix: "auto",
      ar: "لوحة كهرباء مفتوحة وأمامها طرود: خطر صعق وحريق، ويجب الوصول إليها بسرعة عند الطوارئ. تُغلق اللوحة ويُترك أمامها متر خالٍ.",
      en: "Electrical panel left open with boxes in front of it: shock and fire risk, and it must be reachable fast in an emergency. Close it and keep a metre clear.",
      short: ["لوحة كهرباء مفتوحة", "Open electrical panel"],
      lane: "wall",
      walls: ["C24", "R", "L"],
      build(g) {
        const M = mats();
        mesh(new THREE.BoxGeometry(0.82, 1.1, 0.24), [M.metal, M.metal, M.metal, M.metal, M.panelIn, M.metal], 0, 1.5, 0.12, g);
        const hinge = new THREE.Group();
        hinge.position.set(0.41, 1.5, 0.25);
        hinge.rotation.y = 1.95;
        g.add(hinge);
        mesh(new THREE.BoxGeometry(0.82, 1.1, 0.03), [M.metal, M.metal, M.metal, M.metal, M.panelOut, M.panelOut], -0.41, 0, 0, hinge);
        for (const x of [-0.2, 0.15]) mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.95, 8), M.dark, x, 0.48, 0.1, g);
        mesh(BOX(), M.box, -0.25, 0.25, 0.75, g).rotation.y = 0.15;
        mesh(BOX(), M.box, 0.45, 0.25, 0.85, g).rotation.y = -0.2;
        return 1.4;
      },
    },
    heater: {
      fix: "auto",
      ar: "كرتون فارغ مكدّس ملاصق لمدفأة تعمل: مادة سريعة الاشتعال قرب مصدر حرارة. أبعد الكرتون وأرسله إلى منطقة إعادة التدوير.",
      en: "Empty cardboard piled against a running heater: fast-burning material next to a heat source. Move the cardboard away and send it to recycling.",
      short: ["كرتون قرب مدفأة", "Cardboard by a heater"],
      build(g) {
        const M = mats();
        mesh(new THREE.BoxGeometry(0.5, 0.7, 0.3), [M.dark, M.dark, M.dark, M.dark, M.grille, M.dark], 0, 0.4, 0, g);
        mesh(new THREE.BoxGeometry(0.62, 0.05, 0.36), M.dark, 0, 0.03, 0, g);
        for (let i = 0; i < 3; i++) {
          const c = mesh(new THREE.BoxGeometry(0.03, 0.85, 0.9), M.card, 0.34 + i * 0.05, 0.43, 0.05 * i, g);
          c.rotation.z = -0.22 - i * 0.05;
        }
        mesh(BOX(), M.box, -0.65, 0.25, 0.05, g).rotation.y = 0.3;
        mesh(BOX(), M.box, -0.55, 0.75, -0.05, g).rotation.set(0.2, -0.2, 0.25);
        return 1.2;
      },
    },
    cable: {
      hide: true,
      fix: "auto",
      ar: "سلك كهرباء ممدود على أرض الممر: خطر تعثّر وقد تدهسه الرافعة. يُرفع السلك أو يُغطّى بغطاء كابلات.",
      en: "Power cable stretched across the walkway floor: a trip hazard the forklift can run over. Lift it or put a cable cover over it.",
      short: ["سلك على الأرض", "Cable across the floor"],
      lane: "zebra",
      build(g) {
        const M = mats();
        const pts = [];
        for (let i = 0; i <= 10; i++) pts.push(new THREE.Vector3(Math.sin(i * 1.3) * 0.35, 0.03, -1.6 + i * 0.32));
        mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, 0.03, 6), M.cable, 0, 0, 0, g);
        const reel = mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.2, 20), M.orange, 0.1, 0.34, -1.95, g);
        reel.rotation.z = Math.PI / 2;
        mesh(new THREE.BoxGeometry(0.06, 0.62, 0.3), M.dark, 0.25, 0.31, -1.95, g);
        mesh(new THREE.BoxGeometry(0.1, 0.07, 0.14), M.dark, pts[10].x, 0.04, 1.68, g);
        return 1.9;
      },
    },
    knife: {
      hide: true,
      fix: "auto",
      ar: "سكين قطع مفتوحة متروكة فوق طرد: قد تجرح من يرفع الطرد. تُغلق الشفرة بعد كل استعمال وتُحفظ في الجيب.",
      en: "Open box cutter left on top of a parcel: it can cut whoever lifts the box. Retract the blade after every use and pocket it.",
      short: ["سكين مفتوحة", "Open box cutter"],
      build(g) {
        const M = mats();
        mesh(BOX(), M.box, 0, 0.25, 0, g);
        mesh(BOX(), M.box, 0.72, 0.25, 0.12, g).rotation.y = 0.25;
        const k = new THREE.Group();
        k.position.set(0.02, 0.5, 0.06);
        k.rotation.y = 0.5;
        k.scale.setScalar(2.5);
        g.add(k);
        mesh(new THREE.BoxGeometry(0.17, 0.03, 0.045), M.yellow, 0, 0.015, 0, k);
        mesh(new THREE.BoxGeometry(0.04, 0.032, 0.047), M.dark, -0.07, 0.016, 0, k);
        mesh(new THREE.BoxGeometry(0.08, 0.008, 0.03), M.blade, 0.12, 0.016, 0.004, k);
        return 1.0;
      },
    },
    ppe: {
      hide: true,
      fix: "auto",
      ar: "معدات الوقاية مرمية على الأرض: السترة العاكسة والخوذة تُلبسان طوال الوجود في المستودع، ولا تُتركان على الأرض.",
      en: "Protective gear dumped on the floor: the hi-vis vest and helmet are worn the whole time you're in the warehouse, never left lying around.",
      short: ["معدات وقاية مرمية", "PPE on the floor"],
      build(g) {
        const M = mats();
        const v = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), M.vest);
        v.rotation.set(-Math.PI / 2, 0, 0.4);
        v.position.y = 0.02;
        v.receiveShadow = true;
        g.add(v);
        const hm = new THREE.Group();
        hm.position.set(0.62, 0.17, 0.32);
        hm.rotation.set(1.25, 0, 0.5);
        g.add(hm);
        mesh(new THREE.SphereGeometry(0.17, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.helmet, 0, 0, 0, hm);
        mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.02, 18), M.helmet, 0, 0.005, 0.03, hm);
        // قفازا عمل مرميان
        for (const [x, z, r] of [[-0.6, 0.35, 0.6], [-0.42, 0.62, -0.4]]) {
          const gl = mesh(new THREE.BoxGeometry(0.12, 0.04, 0.2), M.glove, x, 0.02, z, g);
          gl.rotation.y = r;
          mesh(new THREE.BoxGeometry(0.035, 0.035, 0.08), M.glove, x + 0.08, 0.02, z - 0.05, g).rotation.y = r + 0.6;
        }
        return 1.0;
      },
    },
    fod: {
      fix: "auto",
      ar: "جسم غريب (FOD) في مكان لا يمر به أحد: صامولة أو مفتاح أو قطعة إطار قد تُسحب إلى محرك طائرة أو تثقب إطاراً. التقطه وضعه في صندوق FOD.",
      en: "Foreign object debris (FOD) in a spot nobody walks past: a nut, a spanner or a tyre scrap can be sucked into an engine or puncture a tyre. Pick it up and put it in the FOD bin.",
      short: ["جسم غريب FOD", "FOD debris"],
      lane: "hidden",
      build(g) {
        const M = mats();
        const kind = Math.floor(Math.random() * 3);
        if (kind === 0) {
          // صامولة وبرغي
          mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.42, 10), M.metal, 0, 0.05, 0, g).rotation.z = Math.PI / 2;
          const n = mesh(new THREE.TorusGeometry(0.09, 0.04, 6, 6), M.metal, 0.32, 0.05, 0.15, g);
          n.rotation.x = Math.PI / 2;
        } else if (kind === 1) {
          // مفتاح ربط
          mesh(new THREE.BoxGeometry(0.62, 0.05, 0.1), M.metal, 0, 0.03, 0, g).rotation.y = 0.6;
          const h = mesh(new THREE.TorusGeometry(0.1, 0.04, 6, 12, Math.PI * 1.5), M.metal, 0.27, 0.03, -0.2, g);
          h.rotation.x = Math.PI / 2;
        } else {
          // قطعة إطار ممزقة
          const t = mesh(new THREE.BoxGeometry(0.6, 0.12, 0.3), M.dark, 0, 0.06, 0, g);
          t.rotation.set(0, 0.4, 0.15);
        }
        return 1.0;
      },
    },
    reefer: {
      fix: "auto",
      ar: "باب وحدة التبريد مفتوح: الحرارة ترتفع فتتلف الأدوية والأطعمة المبرّدة. يُغلق الباب فوراً بعد كل استعمال.",
      en: "Reefer unit door left open: the temperature climbs and spoils chilled medicines and food. Shut the door straight after every use.",
      short: ["باب التبريد مفتوح", "Reefer door open"],
      build(g) {
        const M = mats();
        mesh(new THREE.BoxGeometry(1.4, 2.0, 1.1), [M.reefer, M.reefer, M.white, M.white, M.reeferIn, M.white], 0, 1.0, 0, g);
        const hinge = new THREE.Group();
        hinge.position.set(0.7, 1.0, 0.56);
        hinge.rotation.y = 1.9;
        g.add(hinge);
        mesh(new THREE.BoxGeometry(1.36, 1.94, 0.07), M.white, -0.68, 0, 0.035, hinge);
        mesh(new THREE.BoxGeometry(0.5, 0.18, 0.03), M.temp, -0.35, 2.16, 0.4, g);
        mesh(new THREE.BoxGeometry(0.06, 0.24, 0.06), M.dark, -0.35, 2.06, 0.38, g);
        for (let i = 0; i < 3; i++) {
          const m = new THREE.Mesh(new THREE.PlaneGeometry(1.1 - i * 0.2, 0.7), M.mist);
          m.rotation.x = -Math.PI / 2;
          m.position.set(-0.1 + i * 0.12, 0.03 + i * 0.01, 0.85 + i * 0.2);
          g.add(m);
        }
        return 1.6;
      },
    },

    /* ===== v270: أقل طروداً وأكثر تنوعاً — حيوانات · منطقة التجمع ===== */
    avi: {
      fix: "move",
      lane: "avi",
      ar: "قفص حيوان حي (AVI) متروك في مكان خاطئ: بجانب المواد الخطرة أو في طريق الرافعة. الحيوانات الحية تُحفظ في منطقة هادئة مهوّاة بعيداً عن المواد الخطرة والضجيج.",
      en: "A live-animal (AVI) kennel left in the wrong place: beside dangerous goods or in the forklift route. Live animals are kept in a quiet, ventilated area away from dangerous goods and noise.",
      short: ["قفص حيوان في مكان خاطئ", "Animal kennel misplaced"],
      build(g) {
        const M = mats();
        if (!M.avi) {
          M.avi = std({ map: tex(256, 128, (c, w, h) => { c.fillStyle = "#f57c00"; c.fillRect(0, 0, w, h); c.fillStyle = "#fff"; c.font = "900 34px system-ui,sans-serif"; c.textAlign = "center"; c.fillText("LIVE ANIMALS", w / 2, 48); c.font = "900 40px system-ui,sans-serif"; c.fillText("🐾 AVI", w / 2, 104); }) });
          M.kennel = std({ color: 0xd8cfb8, roughness: 0.55 });
          M.kgrid = std({ map: tex(128, 128, (c, w, h) => { c.fillStyle = "#1b1f24"; c.fillRect(0, 0, w, h); c.strokeStyle = "#cfd8dc"; c.lineWidth = 7; for (let i = 8; i < w; i += 20) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, h); c.stroke(); c.beginPath(); c.moveTo(0, i); c.lineTo(w, i); c.stroke(); } }), metalness: 0.4 });
        }
        const k = M.kennel;
        mesh(new THREE.BoxGeometry(1.05, 0.78, 0.8), [k, k, k, k, M.kgrid, k], 0, 0.42, 0, g);
        mesh(new THREE.BoxGeometry(1.12, 0.06, 0.86), k, 0, 0.84, 0, g);
        mesh(new THREE.BoxGeometry(0.34, 0.06, 0.06), M.dark, 0, 0.92, 0, g);
        const tag = mesh(new THREE.PlaneGeometry(0.5, 0.25), M.avi, 0.53, 0.5, 0, g);
        tag.rotation.y = Math.PI / 2;
        const top = mesh(new THREE.PlaneGeometry(0.5, 0.25), M.avi, 0, 0.875, 0.1, g);
        top.rotation.x = -Math.PI / 2;
        return 1.2;
      },
    },
    stray: {
      fix: "auto",
      hide: true,
      ar: "حيوان سائب جالس في المستودع: قد يعبر أمام الرافعة أو يعضّ أحداً أو يلوّث الشحنات. أبلغ ليُمسك ويُوضع في قفص.",
      en: "A stray animal sitting in the warehouse: it could dart in front of the forklift, bite someone or soil the cargo. Report it so it is caught and caged.",
      short: ["حيوان سائب", "Stray animal"],
      build(g) {
        const pick = STRAYS[Math.floor(Math.random() * STRAYS.length)];
        if (THREE.GLTFLoader)
          new THREE.GLTFLoader().load("game/models/" + pick[0] + ".glb", (gl) => {
            const m = gl.scene;
            m.updateMatrixWorld(true);
            const bb = new THREE.Box3().setFromObject(m);
            m.scale.setScalar(pick[1] / Math.max(0.01, bb.max.y - bb.min.y));
            m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
            g.add(m);
            const clip = (gl.animations || []).find((c) => /Sit$/.test(c.name)) || (gl.animations || []).find((c) => /Idle$/.test(c.name));
            if (clip) {
              const mix = new THREE.AnimationMixer(m);
              mix.clipAction(clip).play();
              g.userData.mix = mix;
            }
          });
        return 0.9;
      },
    },
    muster: {
      fix: "auto",
      lane: "muster",
      ar: "منطقة التجمع مسدودة: منصات فارغة وعربة متروكة فوق نقطة التجمع. في حالات الطوارئ يجب أن تبقى خالية ليتجمع فيها العاملون ويُعدّوا.",
      en: "Muster point blocked: empty pallets and an abandoned trolley on the assembly point. In an emergency it must be clear so staff can gather and be counted.",
      short: ["منطقة التجمع مسدودة", "Muster point blocked"],
      build(g) {
        const M = mats();
        for (let i = 0; i < 4; i++) {
          const p = new THREE.Group();
          p.position.set(-0.55, i * 0.2, 0);
          p.rotation.y = (i % 2 ? 0.12 : -0.08);
          g.add(p);
          palletBase(p);
        }
        mesh(new THREE.BoxGeometry(1.1, 0.06, 0.7), M.metal, 0.9, 0.32, 0.4, g);
        mesh(new THREE.BoxGeometry(0.05, 0.9, 0.7), M.metal, 1.42, 0.75, 0.4, g);
        wheel(0.09, 0.05, 0.5, 0.09, 0.1, g);
        wheel(0.09, 0.05, 0.5, 0.09, 0.7, g);
        wheel(0.09, 0.05, 1.3, 0.09, 0.1, g);
        wheel(0.09, 0.05, 1.3, 0.09, 0.7, g);
        return 1.7;
      },
    },
  };
  /* القطط والكلاب الحقيقية (مجسّمات progress-game) بارتفاع موحّد */
  const STRAYS = [["cats/orange-tabby", 0.62], ["cats/black-cat", 0.62], ["cats/tuxedo", 0.62], ["dogs/golden-retriever", 1.05], ["dogs/corgi", 0.8], ["dogs/dalmatian", 1.05]];
  /* الطرود (صناديق كرتون) لا تتجاوز اثنين من مخالفات الجولة الخمس — والباقي معدات وحيوانات وطوارئ */
  const PARCEL = { stack: 1, upside: 1, leak: 1, walkway: 1, ext: 1, dgmix: 1, nolabel: 1, lithium: 1, caopax: 1 };
  const PARCEL_MAX = 2;
  const WEIGHT = { avi: 2, stray: 2, muster: 1.5, dgmix: 1.5 }; // ما طلبه المستخدم يظهر أكثر قليلاً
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
    if (K.lane === "hidden") {
      const s = HIDDEN_SPOTS.filter((h) => Math.abs(h.x - px.x) < 14 && Math.hypot(h.x - px.x, h.z - px.z) > 4);
      if (!s.length) return null;
      const h = s[Math.floor(Math.random() * s.length)];
      return { x: h.x, z: h.z, ry: rnd(-0.6, 0.6) };
    }
    if (K.lane === "wall") {
      const s = WALL_SPOTS.filter((w) => K.walls.indexOf(w.id) >= 0 && Math.abs(w.x - px.x) < 14);
      return s.length ? s[Math.floor(Math.random() * s.length)] : null;
    }
    if (K.lane === "dg" || K.lane === "muster") {
      const p = K.lane === "dg" ? dgSpot(new Set()) : { x: MUSTER.x + rnd(-0.6, 0.6), z: MUSTER.z + rnd(-0.5, 0.5), ry: rnd(-0.4, 0.4) };
      return p && Math.abs(p.x - px.x) < 14 && Math.hypot(p.x - px.x, p.z - px.z) > 3 ? p : null;
    }
    if (K.lane === "avi") {
      const p = aviSpot();
      if (p) return Math.abs(p.x - px.x) < 14 && Math.hypot(p.x - px.x, p.z - px.z) > 3 ? p : null;
    }
    if (K.lane === "ext") {
      if (window.ExtClear) return null; // درس «ممر الطفاية المسدود» في ext-clear.js يحل محل هذه المخالفة: لا صناديق أخرى فوق المنطقة المخططة
      const s = EXT_SPOTS.filter((p) => Math.abs(p.x - px.x) < 12);
      if (!s.length) return null;
      const p = s[Math.floor(Math.random() * s.length)];
      return { x: p.x, z: p.z + 1.45, ry: 0 }; // أمام الطفاية في الفراغ بين المنطقتين
    }
    for (let tries = 0; tries < 24; tries++) {
      const x = Math.max(-28, Math.min(28, px.x + rnd(-11, 11)));
      const z = K.lane === "zebra" ? rnd(1.9, 3.1) : K.lane === "fork" || K.lane === "avi" ? rnd(5.4, 6.4) : rnd(-3.4, 5.6);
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

  function make(kind, p) {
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
      return { kind, g, hit, ring, t: 0 };
  }
  function spawn() {
    const pool = ORDER.filter((k) => k !== H.last);
    for (let i = 0; i < pool.length; i++) {
      const kind = pool[Math.floor(Math.random() * pool.length)];
      const p = spotFor(kind);
      if (!p) continue;
      H.cur = make(kind, p);
      H.last = kind;
      chip(true);
      return true;
    }
    return false;
  }

  function drop(c) {
    if (c.g.parent) c.g.parent.remove(c.g);
    c.g.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o === c.ring) o.material.dispose();
    });
  }
  function clear() {
    if (!H.cur) return;
    drop(H.cur);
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
      H.chip.innerHTML =
        c.fix === "clean" ? "🧹 " + T("بلّغت عامل النظافة — في الطريق", "Janitor called — on the way")
        : c.fix === "auto" ? "📋 " + T("بلّغت المشرف — تُعالَج الآن", "Supervisor told — being fixed now")
        : "🚜 " + T("بلّغت العامل — في الطريق لنقلها", "Worker called — on the way to move it");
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
    if (c.fix === "auto") {
      // معالجة لا يحملها عامل (باب، لوحة، رافعة…): تختفي بعد لحظة
      if (c.hT > 2.5) done();
      return;
    }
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

  /* ---------- جولة التفتيش قبل تشغيل الحزام ---------- */
  const SWEEP = { N: 5, DUR: 60, HINT: 40, MISS: 10, ALL: 100, REVEAL: 4, LOW: 10 };
  const SW = { pending: true, on: false, t: 0, wait: 0, items: [], reveal: null, revealT: 0, ui: null, tick: 0 };
  let checkMat = null;
  const checkSprite = () => {
    if (!checkMat)
      checkMat = new THREE.SpriteMaterial({
        map: tex(128, 128, (g) => {
          g.fillStyle = "#2e7d32";
          g.beginPath();
          g.arc(64, 64, 58, 0, Math.PI * 2);
          g.fill();
          g.strokeStyle = "#fff";
          g.lineWidth = 14;
          g.lineCap = "round";
          g.beginPath();
          g.moveTo(34, 66);
          g.lineTo(56, 88);
          g.lineTo(96, 42);
          g.stroke();
        }),
        depthTest: false,
        transparent: true,
      });
    const sp = new THREE.Sprite(checkMat);
    sp.scale.setScalar(0.75);
    sp.renderOrder = 10;
    sp.raycast = () => {}; // لا تلتقطها أشعة النقر في game.js (Sprite يحتاج Raycaster.camera وإلا رمى خطأ)
    return sp;
  };
  // خلط عشوائي (Fisher–Yates)
  const shuffle = (a) => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  /* مكان في أي جزء من أرض العمل (لا قرب اللاعب فقط)، بعيداً عن المخالفات الأخرى وعن نقطة البداية */
  function sweepSpot(kind, placed, walls) {
    const K = KINDS[kind];
    if (K.lane === "wall") {
      const s = WALL_SPOTS.filter((w) => K.walls.indexOf(w.id) >= 0 && !walls.has(w.id));
      if (!s.length) return null;
      const w = s[Math.floor(Math.random() * s.length)];
      walls.add(w.id);
      return w;
    }
    if (K.lane === "ext") return spotFor(kind);
    if (K.lane === "dg" || K.lane === "muster") {
      const p = K.lane === "dg" ? dgSpot(walls) : walls.has(MUSTER.id) ? null : { id: MUSTER.id, x: MUSTER.x + rnd(-0.6, 0.6), z: MUSTER.z + rnd(-0.5, 0.5), ry: rnd(-0.4, 0.4) };
      if (p) walls.add(p.id);
      return p;
    }
    if (K.lane === "avi") {
      const p = aviSpot();
      if (p && !placed.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < 4.5)) return p;
    }
    // مكان غير مألوف: دائماً لـ FOD، وبنسبة HIDE_CHANCE للأنواع القابلة للإخفاء (لا كلها في أماكن سهلة)
    if (K.lane === "hidden" || (K.hide && Math.random() < HIDE_CHANCE)) {
      const s = HIDDEN_SPOTS.filter((h) => !walls.has(h.id) && !placed.some((q) => Math.hypot(h.x - q.x, h.z - q.z) < 4.5));
      if (s.length) {
        const h = s[Math.floor(Math.random() * s.length)];
        walls.add(h.id);
        return { x: h.x, z: h.z, ry: rnd(-0.6, 0.6) };
      }
      if (K.lane === "hidden") return null;
    }
    for (let tries = 0; tries < 40; tries++) {
      const x = rnd(-23, 25.5);
      const z = K.lane === "zebra" ? rnd(1.9, 3.1) : K.lane === "fork" || K.lane === "avi" ? rnd(5.4, 6.4) : rnd(-3.4, 5.6);
      if (Math.hypot(x - px.x, z - px.z) < 4) continue;
      if (placed.some((q) => Math.hypot(x - q.x, z - q.z) < 5.5)) continue;
      if (typeof fk !== "undefined" && Math.hypot(x - fk.position.x, z - fk.position.z) < 4.5) continue;
      if (Math.abs(x - (typeof gameRules !== "undefined" ? gameRules.fodZoneX : -3.1)) < 2.2 && z < -2) continue;
      if (window.SmallFireRules && Math.hypot(x - SmallFireRules.RULES.POS.x, z - SmallFireRules.RULES.POS.z) < 2.4) continue;
      return { x, z, ry: rnd(-0.5, 0.5) };
    }
    return null;
  }
  function sweepUi() {
    chip(true);
    if (!H.chip) return;
    H.chip.innerHTML = "";
    const t = document.createElement("span");
    const b = document.createElement("button");
    b.type = "button";
    b.className = "sw-skip";
    b.textContent = "⏭ " + T("شغّل الحزام", "Start the belt");
    b.style.cssText = "pointer-events:auto;margin-inline-start:8px;padding:2px 10px;border-radius:999px;border:1px solid #ffc107;background:rgba(255,193,7,.16);color:#ffe082;font:inherit;font-weight:900;cursor:pointer";
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      if (SW.on) finishSweep("skip");
    });
    H.chip.style.pointerEvents = "auto";
    H.chip.append(t, b);
    SW.ui = t;
  }
  function sweepText() {
    if (!SW.ui) return;
    const n = SW.items.filter((c) => c.found).length;
    const left = Math.max(0, Math.ceil(SWEEP.DUR - SW.t));
    SW.ui.innerHTML =
      "🔦 " + T("جولة تفتيش قبل تشغيل الحزام — المخالفات: ", "Pre-shift safety walk — violations: ") +
      "<b>" + n + "/" + SW.items.length + "</b> · " +
      (left <= SWEEP.LOW
        ? '<b class="sw-low" style="color:#fff;background:#e53935;padding:0 7px;border-radius:7px;display:inline-block;animation:pulse .5s infinite alternate">⏱ ' + left + T(" ث", "s") + "</b>"
        : "<b>" + left + T(" ث", "s") + "</b>");
    // آخر 10 ثوانٍ: الوقت بالأحمر مع دقّة كل ثانية (أحدّ في آخر 5)
    if (left <= SWEEP.LOW && left > 0 && left !== SW.tick) {
      SW.tick = left;
      snd(left <= 5 ? "crit" : "warn");
    }
  }
  function startSweep() {
    SW.pending = false;
    SW.tick = 0;
    const placed = [];
    const walls = new Set();
    // ترتيب عشوائي موزون (Efraimidis–Spirakis): الأوزان الأعلى تتقدم غالباً
    const kinds = shuffle(ORDER.slice())
      .map((k) => [k, Math.pow(Math.random(), 1 / (WEIGHT[k] || 1))])
      .sort((a, b) => b[1] - a[1])
      .map((e) => e[0]);
    let parcels = 0;
    for (const kind of kinds) {
      if (SW.items.length >= SWEEP.N) break;
      if (PARCEL[kind] && parcels >= PARCEL_MAX) continue;
      const p = sweepSpot(kind, placed, walls);
      if (!p) continue;
      placed.push(p);
      if (PARCEL[kind]) parcels++;
      SW.items.push(make(kind, p));
    }
    if (!SW.items.length) return;
    SW.on = true;
    SW.t = 0;
    sweepUi();
    sweepText();
    snd("warn");
    toast(
      "🔦 " + T("الحزام متوقف: جولة تفتيش. ابحث عن " + SW.items.length + " مخالفات سلامة في المستودع — المسها أو اقترب واضغط ✋", "The belt is stopped for a safety walk. Find " + SW.items.length + " safety violations around the warehouse — tap one or get close and press ✋"),
      "#ffd54a",
      5600,
    );
  }
  function sweepReport(c) {
    if (!c || c.found || !SW.on) return;
    const k = KINDS[c.kind];
    c.found = true;
    score += REWARD;
    H.found++;
    snd("ship");
    spawnFloatTag("+" + REWARD + " ⚠️", "#ffd54a", "big");
    toast("✅ " + T(k.ar, k.en), "#ffd54a", 4600);
    c.hit.visible = false;
    c.ring.visible = false;
    const sp = checkSprite();
    sp.position.y = 2.7;
    c.g.add(sp);
    if (typeof hud === "function") hud();
    sweepText();
    if (SW.items.every((x) => x.found)) finishSweep("all");
  }
  function finishSweep(why) {
    if (!SW.on) return;
    SW.on = false;
    const missed = SW.items.filter((c) => !c.found);
    SW.items.filter((c) => c.found).forEach(drop);
    if (why === "skip") missed.forEach(drop);
    else if (missed.length) {
      let lostAll = 0;
      for (const c of missed) {
        const lost = Math.min(score, SWEEP.MISS);
        score -= lost;
        lostAll += lost;
        H.missed++;
        if (typeof logMistake === "function") logMistake({ k: "hazard", kind: c.kind, pts: lost });
        c.ring.material.color.setHex(0xff3030);
        c.hit.visible = false;
      }
      SW.reveal = missed;
      SW.revealT = 0;
      snd("error");
      if (lostAll) spawnFloatTag("−" + lostAll + " ⚠️", "#ff5252");
      toast("⏱ " + T("فاتتك: ", "You missed: ") + missed.map((c) => T(KINDS[c.kind].short[0], KINDS[c.kind].short[1])).join(" · "), "#ff8a65", 5200);
    }
    if (why === "all") {
      score += SWEEP.ALL;
      spawnFloatTag("+" + SWEEP.ALL + " 🔦", "#69f0ae", "big");
      toast("🏅 " + T("جولة كاملة! وجدت كل المخالفات +" + SWEEP.ALL, "Perfect walk! You found every violation +" + SWEEP.ALL), "#69f0ae", 4200);
    }
    SW.items = [];
    SW.ui = null;
    if (H.chip) H.chip.style.pointerEvents = "";
    chip(false);
    if (typeof hud === "function") hud();
    setTimeout(() => {
      if (typeof run !== "undefined" && run) {
        snd("horn");
        toast("🟢 " + T("تشغيل الحزام — بدأت الوردية", "Belt running — the shift has started"), "#69f0ae", 2600);
      }
    }, why === "skip" ? 0 : 900);
  }
  function clearSweep() {
    SW.items.forEach(drop);
    if (SW.reveal) SW.reveal.forEach(drop);
    SW.items = [];
    SW.reveal = null;
    SW.on = false;
    SW.ui = null;
    if (H.chip) H.chip.style.pointerEvents = "";
  }
  function sweepUpdate(dt) {
    if (SW.pending) {
      if (!busy()) startSweep();
      else if ((SW.wait += dt) > 30) SW.pending = false; // أمان: لا تبقى الوردية مجمّدة إن تعذّر بدء الجولة
      return SW.pending || SW.on;
    }
    if (!SW.on) return false;
    if (dt <= 0) return true;
    SW.t += dt;
    sweepText();
    if (SW.t > SWEEP.HINT) for (const c of SW.items) if (!c.found) c.ring.material.opacity = 0.18 + 0.14 * Math.sin(SW.t * 4);
    if (SW.t >= SWEEP.DUR) finishSweep("time");
    return true;
  }
  const sweepNear = (r) => {
    let best = null,
      bd = r;
    for (const c of SW.items) {
      if (c.found) continue;
      const d = Math.hypot(c.g.position.x - px.x, c.g.position.z - px.z);
      if (d <= bd) {
        bd = d;
        best = c;
      }
    }
    return best;
  };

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
    if (SW.on && !busy() && e.target === R.domElement) {
      const r = R.domElement.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, C);
      const hits = ray.intersectObjects(SW.items.filter((c) => !c.found).map((c) => c.hit), false);
      if (!hits.length) return;
      e.stopPropagation();
      e.preventDefault();
      sweepReport(SW.items.find((c) => c.hit === hits[0].object));
      return;
    }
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
    // الحيوان السائب الجالس: يتنفس ويتلفت بمقطع Sit (يتوقف مع تجميد اللعبة)
    if (dt > 0) for (const c of SW.items.concat(H.cur ? [H.cur] : [], SW.reveal || [])) if (c.g.userData.mix) c.g.userData.mix.update(Math.min(dt, 0.05));
    if (!run) {
      if (H.cur) clear();
      return;
    }
    if (SW.reveal) {
      // المخالفات الفائتة تومض بالأحمر لحظات بعد انتهاء الجولة ثم تُزال
      SW.revealT += dt;
      for (const c of SW.reveal) c.ring.material.opacity = 0.3 + 0.25 * Math.sin(SW.revealT * 8);
      if (SW.revealT > SWEEP.REVEAL) {
        SW.reveal.forEach(drop);
        SW.reveal = null;
      }
    }
    if (sweepUpdate(dt)) return;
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
    clearSweep();
    SW.pending = true;
    SW.wait = 0;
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
    if (SW.on && !busy() && typeof px !== "undefined" && !(typeof held !== "undefined" && held)) {
      const c = sweepNear(3.2);
      if (c) {
        sweepReport(c);
        return true;
      }
      return false;
    }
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
    sweepRules: SWEEP,
    /* الجولة جارية أو تنتظر البدء مع بداية الوردية: game.js يوقف الحزام والطرود والساعة */
    get sweeping() {
      return SW.on || (SW.pending && typeof run !== "undefined" && run);
    },
    get sweep() {
      return SW;
    },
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
