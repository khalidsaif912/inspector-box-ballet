/* ===== ممر الطفاية المسدود: صناديق أمام طفاية الحريق، تنبيه واضح، ثم عامل يخليها =====
   مع بداية كل وردية توضع صناديق على منصة أمام طفاية الحريق (عمود x = -24 بين غرفة التجميد و«تبريد»)
   فوق علامة «أبقِ الممر خالياً». تحجب الطريق جزئياً (يبقى أخذ الطفاية ممكناً من الجانب).
   حين يندلع الحريق الصغير ويتجه الموظف إلى الطفاية: بطاقة تنبيه كبيرة عن خطورة عرقلة الوصول إلى
   معدات الإطفاء، ثم يدخل عامل من باب الرصيف الأيسر، يحمل الصناديق، ويضعها في «منطقة التخزين المؤقت»
   المعلّمة قرب الباب، ثم يغادر. مرة واحدة في الوردية. لا نقاط ولا خصم: درس سلامة.

   النموذج: game/models/cargo-worker.glb (Meshy من صورة عامل حقيقي) وإن لم يتوفر فـ mixamo-worker.glb.
   game.js لا يحتاج إلا استدعاء ExtClear.reset() مع كل وردية؛ الحركة تُحدَّث بحلقة rAF خاصة تحترم «run». */
(function () {
  "use strict";
  const T = (a, e) => (window.I18N ? I18N.T(a, e) : a);
  const H = 3.15; // طول الموظفين في المشهد
  const SPEED = 2.4; // م/ث مشياً
  const DOOR = { x: -38.5, z: 6 }; // خارج باب الرصيف الأيسر (DOCK.z = 6)
  const PAD = { x: -29.2, z: 8.7 }; // منطقة التخزين المؤقت المخصصة
  const NEAR_WARN = 8.5; // يقترب الموظف من الطفاية أثناء الحريق ← التنبيه

  const E = {
    boxes: null,
    obs: null,
    pad: null,
    root: null,
    model: null,
    mixer: null,
    actions: {},
    clips: {},
    cur: null,
    shown: false,
    state: "off", // off · wait · enter · toBoxes · pick · toPad · drop · leave
    path: [],
    x: DOOR.x,
    z: DOOR.z,
    yaw: 0,
    t: 0,
    warned: false,
    done: false,
    fireSeen: false,
    lastD: 99,
    loading: false,
  };

  const spot = () => {
    const s = window.Hazards && Hazards.extSpot ? Hazards.extSpot() : { x: -24, z: -11.4 };
    return { x: s.x, z: s.z + 0.35 }; // فوق علامة «أبقِ خالياً» أمام العمود
  };

  /* ---------- الصناديق والمنصة ---------- */
  let boxTex = null;
  function boxMat() {
    if (!boxTex) {
      const c = document.createElement("canvas");
      c.width = c.height = 128;
      const g = c.getContext("2d");
      g.fillStyle = "#b8895a";
      g.fillRect(0, 0, 128, 128);
      g.fillStyle = "#d8b07c";
      g.fillRect(54, 0, 20, 128);
      g.strokeStyle = "rgba(70,40,15,.45)";
      g.lineWidth = 4;
      g.strokeRect(2, 2, 124, 124);
      g.fillStyle = "rgba(40,25,10,.55)";
      g.font = "900 22px sans-serif";
      g.fillText("↑↑", 14, 34);
      boxTex = new THREE.CanvasTexture(c);
      boxTex.encoding = THREE.sRGBEncoding;
    }
    return new THREE.MeshStandardMaterial({ map: boxTex, roughness: 0.85 });
  }
  function makeBoxes() {
    const g = new THREE.Group();
    g.name = "ext-boxes";
    const wood = new THREE.MeshStandardMaterial({ color: 0x9c7446, roughness: 0.9 });
    const pal = new THREE.Group();
    [-0.45, 0, 0.45].forEach((o) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.11, 0.16), wood);
      m.position.set(0, 0.055, o);
      pal.add(m);
    });
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.05, 1.1), wood);
    top.position.y = 0.135;
    pal.add(top);
    g.add(pal);
    const M = boxMat();
    const cargo = new THREE.Group(); // ما يحمله العامل
    [
      [-0.3, 0.42, 0, 0.6, 0.55, 0.6, 0.08],
      [0.32, 0.42, 0.05, 0.6, 0.55, 0.6, -0.1],
      [0.0, 0.94, 0.02, 0.62, 0.5, 0.55, 0.15],
    ].forEach(([x, y, z, w, h, d, ry]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M);
      m.position.set(x, y, z);
      m.rotation.y = ry;
      m.castShadow = m.receiveShadow = true;
      cargo.add(m);
    });
    g.add(cargo);
    g.userData.cargo = cargo;
    g.userData.pallet = pal;
    g.traverse((o) => {
      if (o.isMesh) o.castShadow = o.receiveShadow = true;
    });
    return g;
  }
  function makePad() {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 384;
    const g = c.getContext("2d");
    g.clearRect(0, 0, 512, 384);
    g.fillStyle = "rgba(242,196,0,.14)";
    g.fillRect(0, 0, 512, 384);
    // إطار مخطط أصفر/أسود
    g.save();
    g.beginPath();
    g.rect(0, 0, 512, 384);
    g.rect(26, 26, 460, 332);
    g.clip("evenodd");
    g.fillStyle = "#f2c400";
    g.fillRect(0, 0, 512, 384);
    g.fillStyle = "#15181c";
    for (let k = -384; k < 900; k += 40) {
      g.beginPath();
      g.moveTo(k, 0);
      g.lineTo(k + 20, 0);
      g.lineTo(k + 20 - 384, 384);
      g.lineTo(k - 384, 384);
      g.closePath();
      g.fill();
    }
    g.restore();
    g.fillStyle = "rgba(255,255,255,.88)";
    g.textAlign = "center";
    g.font = '900 64px "Cairo","Segoe UI",sans-serif';
    g.fillText("تخزين مؤقت", 256, 175);
    g.font = '800 40px "Cairo","Segoe UI",sans-serif';
    g.fillText("TEMP STORAGE", 256, 250);
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 1.95),
      new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }),
    );
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = Math.PI / 2;
    m.position.set(PAD.x, 0.014, PAD.z);
    m.receiveShadow = true;
    return m;
  }

  function placeBoxes() {
    if (typeof S === "undefined") return;
    if (!E.pad) {
      E.pad = makePad();
      S.add(E.pad);
    }
    if (E.boxes) {
      E.boxes.parent && E.boxes.parent.remove(E.boxes);
      E.boxes = null;
    }
    const p = spot();
    E.boxes = makeBoxes();
    E.boxes.position.set(p.x, 0, p.z);
    S.add(E.boxes);
    if (typeof STATIC_OBSTACLES !== "undefined") {
      unblock();
      E.obs = { minX: p.x - 0.62, maxX: p.x + 0.62, minZ: p.z - 0.52, maxZ: p.z + 0.52 };
      STATIC_OBSTACLES.push(E.obs);
    }
  }
  function unblock() {
    if (E.obs && typeof STATIC_OBSTACLES !== "undefined") {
      const i = STATIC_OBSTACLES.indexOf(E.obs);
      if (i >= 0) STATIC_OBSTACLES.splice(i, 1);
    }
    E.obs = null;
  }

  /* ---------- بطاقة التنبيه ---------- */
  function css() {
    if (document.getElementById("extw-css")) return;
    const s = document.createElement("style");
    s.id = "extw-css";
    s.textContent = `
#extw{position:fixed;left:50%;top:clamp(70px,13vh,140px);transform:translate(-50%,-12px) scale(.96);z-index:8800;width:min(600px,calc(100vw - 24px));
  opacity:0;transition:opacity .25s,transform .35s cubic-bezier(.2,.9,.3,1.25);pointer-events:none;font-family:"Cairo","Segoe UI",system-ui,sans-serif}
#extw.on{opacity:1;transform:translate(-50%,0) scale(1)}
#extw .c{border-radius:20px;overflow:hidden;box-shadow:0 18px 50px rgba(0,0,0,.5),0 0 0 3px #ff3b30;background:#fff8f2;color:#1b0f0c;animation:extwPulse 1s ease-in-out infinite}
@keyframes extwPulse{50%{box-shadow:0 18px 50px rgba(0,0,0,.5),0 0 0 6px #ff3b30,0 0 40px rgba(255,59,48,.55)}}
#extw .h{display:flex;align-items:center;gap:12px;padding:12px 18px;color:#fff;font-weight:900;font-size:clamp(17px,2.6vw,22px);
  background:repeating-linear-gradient(-45deg,#d92c22 0 18px,#ef3b30 18px 36px)}
#extw .h b{display:inline-grid;place-items:center;width:42px;height:42px;border-radius:50%;background:#fff;font-size:24px;flex:none}
#extw .b{padding:12px 18px 6px;font-size:clamp(14.5px,2vw,16.5px);line-height:1.75;font-weight:700}
#extw .b strong{color:#c4251c}
#extw ul{margin:6px 0 4px;padding-inline-start:20px}
#extw .f{display:flex;align-items:center;gap:10px;margin:4px 12px 12px;padding:9px 12px;border-radius:12px;background:#1b2530;color:#e9f2f8;font-weight:800;font-size:14.5px}
#extw .f i{font-style:normal;font-size:20px}
@media (prefers-reduced-motion:reduce){#extw .c{animation:none}}
`;
    document.head.appendChild(s);
  }
  let warnT = 0;
  function warn() {
    css();
    let el = document.getElementById("extw");
    if (!el) {
      el = document.createElement("div");
      el.id = "extw";
      el.setAttribute("role", "alert");
      document.body.appendChild(el);
    }
    const en = window.I18N && I18N.lang === "en";
    el.dir = en ? "ltr" : "rtl";
    el.innerHTML = `<div class="c">
<div class="h"><b>🧯</b><span>${T("ممر طفاية الحريق مسدود!", "The path to the fire extinguisher is blocked!")}</span></div>
<div class="b">${T(
      "عرقلة الوصول إلى طفاية الحريق <strong>تؤخّر الإطفاء في الثواني الأولى الحاسمة</strong>، فتنتشر النار وتتعرض الأرواح والشحنات للخطر.<ul><li>يجب أن يبقى أمام معدات الإطفاء <strong>ممر خالٍ دائماً</strong> — لا صناديق ولا منصات.</li><li>العلامة الحمراء على الأرض أمام العمود تعني: ممنوع الوضع هنا.</li></ul>",
      "Blocking access to an extinguisher <strong>delays the first, critical seconds of firefighting</strong>, letting the fire spread and putting people and cargo at risk.<ul><li>Firefighting equipment must <strong>always keep a clear path</strong> — no boxes, no pallets.</li><li>The red floor mark in front of the post means: never place anything here.</li></ul>",
    )}</div>
<div class="f"><i>👷</i><span>${T("عامل في الطريق لنقل الصناديق إلى منطقة التخزين المؤقت…", "A worker is on the way to move the boxes to the temporary storage area…")}</span></div>
</div>`;
    requestAnimationFrame(() => el.classList.add("on"));
    clearTimeout(warnT);
    warnT = setTimeout(() => el.classList.remove("on"), 8500);
    try {
      if (typeof snd === "function") snd("error");
    } catch (e) {}
    try {
      if (window.MsgFeed && MsgFeed.push) MsgFeed.push("🧯 " + T("ممر الطفاية كان مسدوداً بالصناديق", "The extinguisher path was blocked by boxes"));
    } catch (e) {}
  }

  /* ---------- العامل ---------- */
  function load(urls) {
    if (E.loading || E.model) return;
    E.loading = true;
    const tryOne = (i) => {
      if (i >= urls.length) {
        E.loading = false;
        return;
      }
      new THREE.GLTFLoader().load(
        urls[i],
        (gltf) => {
          const model = gltf.scene;
          model.traverse((o) => {
            if (o.isMesh || o.isSkinnedMesh) {
              o.castShadow = o.receiveShadow = true;
              o.frustumCulled = false;
              [].concat(o.material).forEach((m) => {
                if ("metalness" in m) m.metalness = 0;
              });
            }
          });
          model.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(model);
          const k = H / Math.max(0.1, box.max.y - box.min.y);
          model.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
          const root = new THREE.Group();
          root.scale.setScalar(k);
          root.add(model);
          root.visible = false;
          E.mixer = new THREE.AnimationMixer(model);
          const pick = (re, not) => (gltf.animations || []).find((c) => re.test(c.name) && !(not && not.test(c.name)));
          E.clips = {
            walk: pick(/walk/i, /carry|phone|text/i) || pick(/jog/i, /carry/i),
            idle: pick(/idle/i, /carry/i),
            carry: pick(/carry.*(walk|jog)|walk.*carry/i),
            carryIdle: pick(/carry.*idle/i),
            pick: pick(/pick|bend|lift/i),
          };
          (gltf.animations || []).forEach((clip) =>
            clip.tracks.forEach((t) => {
              // في مكانه: نحن نحرّك الجسم
              if (/Hips\.position$/.test(t.name)) {
                const v = t.values,
                  x0 = v[0],
                  z0 = v[2];
                for (let j = 0; j < v.length; j += 3) {
                  v[j] = x0;
                  v[j + 2] = z0;
                }
              }
            }),
          );
          Object.keys(E.clips).forEach((n) => {
            if (!E.clips[n]) return;
            const a = E.mixer.clipAction(E.clips[n]);
            a.enabled = true;
            a.setEffectiveWeight(0);
            a.play();
            E.actions[n] = a;
          });
          if (!E.actions.walk) {
            E.loading = false;
            return tryOne(i + 1);
          }
          E.root = root;
          E.model = model;
          E.k = k;
          S.add(root);
          E.loading = false;
        },
        undefined,
        () => tryOne(i + 1),
      );
    };
    tryOne(0);
  }
  function play(n) {
    const a = E.actions[n] || E.actions.walk;
    if (E.cur === a) return;
    if (E.cur) {
      a.reset().setEffectiveWeight(1).play();
      a.crossFadeFrom(E.cur, 0.25, true);
    } else a.setEffectiveWeight(1);
    E.cur = a;
  }

  function go(state, path) {
    E.state = state;
    E.path = path.slice();
  }
  function walk(dt) {
    const p = E.path[0];
    if (!p) return true;
    const dx = p.x - E.x,
      dz = p.z - E.z,
      d = Math.hypot(dx, dz);
    const step = SPEED * dt;
    if (d <= step) {
      E.x = p.x;
      E.z = p.z;
      E.path.shift();
      return !E.path.length;
    }
    E.x += (dx / d) * step;
    E.z += (dz / d) * step;
    const want = Math.atan2(dx, dz);
    let dy = want - E.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    E.yaw += dy * Math.min(1, dt * 8);
    return false;
  }

  function dispatch() {
    if (E.state !== "wait") return;
    const p = spot();
    E.x = DOOR.x;
    E.z = DOOR.z;
    E.yaw = Math.PI / 2;
    if (E.root) {
      E.root.visible = true;
      E.shown = true;
    }
    go("toBoxes", [
      { x: -31.5, z: 6 },
      { x: -26.3, z: 6 }, // يتجاوز محطة ULD
      { x: p.x - 0.6, z: 0.5 },
      { x: p.x - 0.1, z: p.z + 1.05 },
    ]);
    play("walk");
  }

  function update(dt) {
    if (!E.boxes || E.done) return;
    const SF = window.SmallFire;
    const fireOn = !!(SF && SF.active);
    if (fireOn) E.fireSeen = true;
    // التنبيه: الحريق مشتعل والموظف يتجه إلى الطفاية (اقترب منها) والصناديق ما زالت أمامها
    if (!E.warned && fireOn && typeof px !== "undefined") {
      const s = spot();
      const d = Math.hypot(px.x - s.x, px.z - s.z);
      const closing = d < E.lastD - 0.02;
      E.lastD = d;
      if (d < NEAR_WARN || (closing && d < 13 && (!SF.holding || !SF.holding()))) {
        E.warned = true;
        warn();
        E.state = "wait";
        setTimeout(dispatch, 1600);
      }
    }
    // انتهى الحريق دون أن يقترب: نخلي الممر أيضاً (لا تبقى الصناديق أمام الطفاية)
    if (!E.warned && E.fireSeen && !fireOn) {
      E.warned = true;
      E.state = "wait";
      setTimeout(dispatch, 2500);
    }
    if (E.state === "off" || E.state === "wait") return;
    if (!E.root) {
      // بلا نموذج: تُخلى الصناديق مباشرة
      if (E.state === "toBoxes") {
        unblock();
        E.boxes.position.set(PAD.x, 0, PAD.z);
        E.state = "off";
        E.done = true;
      }
      return;
    }
    E.t += dt;
    if (E.state === "toBoxes") {
      if (walk(dt)) {
        E.state = "pick";
        E.t = 0;
        play(E.actions.pick ? "pick" : "idle");
        E.yaw = Math.PI; // يواجه العمود
      }
    } else if (E.state === "pick") {
      if (E.t > 1.1) {
        // يحمل الصناديق: تنتقل إلى يديه أمام صدره
        unblock();
        const cargo = E.boxes.userData.cargo;
        E.boxes.remove(cargo);
        const hold = new THREE.Group();
        hold.add(cargo);
        cargo.position.set(0, -0.42, 0);
        cargo.scale.setScalar(0.82);
        hold.position.set(0, 1.62 / E.k, 0.5 / E.k); // عند صدره بين ذراعيه (الطول 3.15)
        hold.scale.setScalar(1 / E.k);
        E.root.add(hold);
        E.hold = hold;
        go("toPad", [
          { x: E.x - 0.4, z: 0.5 },
          { x: -26.3, z: 6 },
          { x: PAD.x + 1.4, z: PAD.z - 0.6 },
          { x: PAD.x + 0.7, z: PAD.z },
        ]);
        play(E.actions.carry ? "carry" : "walk");
      }
    } else if (E.state === "toPad") {
      if (walk(dt)) {
        E.state = "drop";
        E.t = 0;
        E.yaw = -Math.PI / 2;
        play(E.actions.carryIdle ? "carryIdle" : "idle");
      }
    } else if (E.state === "drop") {
      if (E.t > 0.9) {
        // يضعها على منصتها في منطقة التخزين المؤقت
        const cargo = E.hold.children[0];
        E.hold.remove(cargo);
        E.root.remove(E.hold);
        E.hold = null;
        cargo.position.set(0, 0, 0);
        cargo.scale.setScalar(1);
        E.boxes.userData.cargo = cargo;
        E.boxes.add(cargo);
        E.boxes.position.set(PAD.x, 0, PAD.z);
        E.boxes.rotation.y = Math.PI / 2;
        try {
          if (typeof toast === "function") toast("✅ " + T("أُخلي ممر الطفاية — الصناديق في منطقة التخزين المؤقت", "Extinguisher path cleared — boxes are in temporary storage"), "#69f0ae", 2200);
        } catch (e) {}
        go("leave", [{ x: -31.5, z: DOOR.z }, DOOR]);
        play("walk");
      }
    } else if (E.state === "leave") {
      if (walk(dt)) {
        E.state = "off";
        E.done = true;
        E.root.visible = false;
        E.shown = false;
      }
    }
    E.root.position.set(E.x, 0, E.z);
    E.root.rotation.y = E.yaw;
    E.mixer && E.mixer.update(dt);
  }

  // حلقة خاصة: تتوقف حين تتوقف اللعبة (run = false)
  let lastT = 0;
  function loop(t) {
    const dt = Math.min(0.05, (t - lastT) / 1000 || 0);
    lastT = t;
    try {
      if (typeof run !== "undefined" && run) update(dt);
    } catch (e) {
      console.warn("[ext-clear]", e);
    }
    requestAnimationFrame(loop);
  }

  function reset() {
    E.warned = false;
    E.done = false;
    E.fireSeen = false;
    E.lastD = 99;
    E.state = "off";
    E.path = [];
    if (E.hold && E.root) {
      E.root.remove(E.hold);
      E.hold = null;
    }
    if (E.root) {
      E.root.visible = false;
      E.shown = false;
    }
    const el = document.getElementById("extw");
    if (el) el.classList.remove("on");
    placeBoxes();
  }

  window.ExtClear = {
    reset,
    get state() {
      return E;
    },
    // المخالفة العشوائية «طفاية محجوبة» لا تظهر ما دامت صناديقنا هناك
    blocking: () => !!E.obs,
  };

  // تهيئة بعد بناء المشهد: الصناديق أولاً، والنموذج متأخراً كي لا يزاحم تحميل الشخصيات الأساسية
  const boot = () => {
    if (typeof S === "undefined" || typeof STATIC_OBSTACLES === "undefined") return setTimeout(boot, 300);
    placeBoxes();
    requestAnimationFrame(loop);
    setTimeout(() => {
      const mobile = matchMedia("(pointer: coarse)").matches;
      load([mobile ? "game/models/cargo-worker-mobile.glb" : "game/models/cargo-worker.glb", "game/models/mixamo-worker.glb"]);
    }, 15000);
  };
  boot();
})();
