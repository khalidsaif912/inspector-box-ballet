/* ===== بطاقة جهاز قياس الجرعة الشخصي (PED) عند حمل طرد RRY =====
   أول مرة في الوردية يحمل فيها الموظف طرداً مشعاً (RRY · الفئة 7) تظهر بطاقة بصورة جهاز
   Tracerco PED-IS وسؤال تعريفي بسيط عنه. السؤال يظهر مرة واحدة فقط في الوردية كاملة.
   الإجابة الصحيحة: +10 نقاط، والخاطئة بلا خصم؛ في الحالتين يظهر شرح قصير عن الجهاز.
   اللعبة تتوقف أثناء البطاقة (run = false) وتستأنف بعد «متابعة».

   game.js يستدعي PedQuiz.onPick(item) عند اكتمال حمل أي طرد، و PedQuiz.reset() مع كل وردية. */
(function () {
  "use strict";
  const T = (a, e) => (window.I18N ? I18N.T(a, e) : a);
  const REWARD = 10;
  const IMG = "game/images/quiz/ped-is.png";

  // نص السؤال والإجابات (الأولى هي الصحيحة؛ تُخلط عند العرض)
  const Q = {
    q: ["ما هذا الجهاز الذي يحمله العاملون عند مناولة الطرود المشعة؟", "What is this device staff carry when handling radioactive parcels?"],
    a: [
      ["جهاز شخصي لقياس جرعة الإشعاع (PED)", "Personal Electronic Dosimeter (PED) — measures radiation dose"],
      ["جهاز لاسلكي للتواصل مع المشرف", "A two-way radio to call the supervisor"],
      ["ماسح باركود لتسجيل الشحنات", "A barcode scanner for logging shipments"],
    ],
    why: [
      "Tracerco PED-IS: يقيس الجرعة ومعدّل الجرعة. يومض بالكهرماني أو الأحمر عند تجاوز حدّ معدّل الجرعة، ويبقى ينبّه عند تجاوز حد الجرعة حتى تُنقل بياناته إلى Dose Vision™.",
      "Tracerco PED-IS: measures dose and dose rate. It flashes amber or red when a dose-rate alarm is exceeded, and keeps flashing on a dose alarm until its data is transferred to Dose Vision™.",
    ],
  };

  const P = { asked: false, open: false, wasRun: false, order: null, correct: 0, done: false };

  function css() {
    if (document.getElementById("ped-css")) return;
    const s = document.createElement("style");
    s.id = "ped-css";
    s.textContent = `
#ped{position:fixed;inset:0;z-index:9000;display:flex;align-items:center;justify-content:center;padding:16px;
  background:radial-gradient(120% 90% at 50% 40%,rgba(10,16,24,.55),rgba(4,8,12,.82));backdrop-filter:blur(3px);opacity:0;transition:opacity .25s}
#ped.on{opacity:1}
#ped .ped-pc{width:min(560px,100%);max-height:100%;overflow:auto;border-radius:22px;color:#0f1a24;font-family:"Cairo","Segoe UI",system-ui,sans-serif;
  background:linear-gradient(180deg,#fffdf6,#f1ece0);box-shadow:0 24px 60px rgba(0,0,0,.45),0 0 0 3px #f2c400 inset;transform:translateY(14px) scale(.97);transition:transform .3s cubic-bezier(.2,.9,.3,1.2)}
#ped.on .ped-pc{transform:none}
#ped .ped-ph{display:flex;align-items:center;gap:10px;padding:12px 18px;border-radius:22px 22px 0 0;color:#1a1300;font-weight:900;font-size:17px;
  background:repeating-linear-gradient(-45deg,#f2c400 0 16px,#ffd84a 16px 32px)}
#ped .ped-ph b{display:inline-grid;place-items:center;width:34px;height:34px;border-radius:50%;background:#1a1300;color:#f2c400;font-size:20px}
#ped .ped-ph small{margin-inline-start:auto;font-weight:800;font-size:13px;background:rgba(26,19,0,.12);padding:3px 10px;border-radius:99px}
#ped .ped-pb{display:grid;grid-template-columns:150px 1fr;gap:16px;padding:16px 18px 6px;align-items:center}
#ped .ped-pi{background:#fff;border-radius:16px;padding:10px;box-shadow:0 6px 18px rgba(0,0,0,.12);display:block}
#ped .ped-pi img{display:block;width:100%;height:auto;max-height:200px;object-fit:contain;margin:0 auto}
#ped .ped-pq{font-size:19px;font-weight:900;line-height:1.5;margin:0}
#ped .ped-pa{display:grid;gap:9px;padding:8px 18px 4px}
#ped .ped-pa button{all:unset;cursor:pointer;display:flex;align-items:center;gap:12px;padding:11px 14px;border-radius:14px;background:#fff;
  font:800 16px "Cairo","Segoe UI",system-ui,sans-serif;color:#0f1a24;box-shadow:0 2px 0 #d9d2c2,0 4px 12px rgba(0,0,0,.06);transition:transform .12s,background .2s}
#ped .ped-pa button:hover:not(:disabled){transform:translateY(-1px);background:#fffbe6}
#ped .ped-pa button:focus-visible{outline:3px solid #2a6df4;outline-offset:2px}
#ped .ped-pa kbd{display:inline-grid;place-items:center;min-width:28px;height:28px;border-radius:8px;background:#0f1a24;color:#fff;font:900 14px ui-monospace,Consolas,monospace}
#ped .ped-pa button.right{background:#dff7e6;box-shadow:0 0 0 3px #22a35a inset}
#ped .ped-pa button.wrong{background:#fde3e1;box-shadow:0 0 0 3px #d6453d inset}
#ped .ped-pa button:disabled{cursor:default}
#ped .ped-pw{margin:10px 18px 0;padding:12px 14px;border-radius:14px;background:#0f1a24;color:#e8f1f8;font-size:14.5px;line-height:1.7;font-weight:700}
#ped .ped-pw[hidden]{display:none}
#ped .ped-pf{display:flex;justify-content:flex-end;padding:12px 18px 16px}
#ped .ped-pf button{all:unset;cursor:pointer;padding:10px 22px;border-radius:12px;background:#f2c400;color:#1a1300;font:900 16px "Cairo","Segoe UI",system-ui,sans-serif;box-shadow:0 3px 0 #b38f00}
#ped .ped-pf button[hidden]{display:none}
#ped .ped-pf button:focus-visible{outline:3px solid #2a6df4;outline-offset:2px}
@media (max-width:520px){#ped .ped-pb{grid-template-columns:96px 1fr}#ped .ped-pq{font-size:16.5px}#ped .ped-pa button{font-size:14.5px}}
`;
    document.head.appendChild(s);
  }

  function blocked() {
    if (typeof run === "undefined" || !run) return true;
    if (typeof caoQ !== "undefined" && caoQ.active) return true;
    if (typeof fire !== "undefined" && (fire.active || fire.keypad)) return true;
    if (typeof STUDY !== "undefined" && STUDY.on) return true;
    if (window.SmallFire && SmallFire.active) return true;
    return false;
  }

  function open() {
    css();
    const L = window.I18N && I18N.lang === "en" ? 1 : 0;
    const order = [0, 1, 2].sort(() => Math.random() - 0.5);
    P.order = order;
    P.correct = order.indexOf(0);
    P.open = true;
    P.done = false;
    P.wasRun = run;
    run = false;
    let el = document.getElementById("ped");
    if (el) el.remove();
    el = document.createElement("div");
    el.id = "ped";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.setAttribute("aria-labelledby", "ped-q");
    el.dir = L ? "ltr" : "rtl";
    el.innerHTML = `<div class="ped-pc">
<div class="ped-ph"><b>☢</b><span>${T("طرد مشع RRY · الفئة 7", "Radioactive parcel RRY · Class 7")}</span><small>${T("سؤال سريع", "Quick question")}</small></div>
<div class="ped-pb"><div class="ped-pi"><img src="${IMG}" alt="${T("جهاز Tracerco PED-IS", "Tracerco PED-IS device")}"></div><p class="ped-pq" id="ped-q"></p></div>
<div class="ped-pa"></div>
<p class="ped-pw" hidden></p>
<div class="ped-pf"><button type="button" hidden>${T("متابعة الوردية ⏎", "Back to the shift ⏎")}</button></div>
</div>`;
    el.querySelector(".ped-pq").textContent = Q.q[L];
    const box = el.querySelector(".ped-pa");
    order.forEach((k, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.innerHTML = `<kbd>${i + 1}</kbd><span></span>`;
      b.lastChild.textContent = Q.a[k][L];
      b.onclick = () => answer(i);
      box.appendChild(b);
    });
    el.querySelector(".ped-pf button").onclick = close;
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add("on"));
    setTimeout(() => {
      const f = box.querySelector("button");
      if (f) f.focus();
    }, 60);
  }

  function answer(i) {
    if (!P.open || P.done) return;
    P.done = true;
    const el = document.getElementById("ped");
    const L = window.I18N && I18N.lang === "en" ? 1 : 0;
    const ok = i === P.correct;
    [...el.querySelectorAll(".ped-pa button")].forEach((b, k) => {
      b.disabled = true;
      b.classList.toggle("right", k === P.correct);
      b.classList.toggle("wrong", k === i && !ok);
    });
    const w = el.querySelector(".ped-pw");
    w.textContent = (ok ? "✅ " : "ℹ️ ") + Q.why[L];
    w.hidden = false;
    const go = el.querySelector(".ped-pf button");
    go.hidden = false;
    go.focus();
    try {
      if (ok) {
        score += REWARD;
        if (typeof snd === "function") snd("ok", 1.3);
        if (typeof spawnFloatTag === "function") spawnFloatTag("+" + REWARD + " ☢️", "#69f0ae");
      } else if (typeof snd === "function") snd("error");
      if (typeof progEmit === "function") progEmit("dgr", { ok });
      if (typeof hud === "function") hud();
    } catch (e) {}
  }

  function close() {
    if (!P.open) return;
    P.open = false;
    const el = document.getElementById("ped");
    if (el) {
      el.classList.remove("on");
      setTimeout(() => el.remove(), 260);
    }
    if (P.wasRun) {
      run = true;
      if (typeof last !== "undefined") last = performance.now();
      if (typeof clearMovement === "function") clearMovement();
    }
  }

  window.addEventListener(
    "keydown",
    (e) => {
      if (!P.open) return;
      if (!P.done && /^[1-3]$/.test(e.key)) {
        e.preventDefault();
        e.stopPropagation();
        answer(+e.key - 1);
      } else if (P.done && (e.key === "Enter" || e.key === "Escape" || e.key === " ")) {
        e.preventDefault();
        e.stopPropagation();
        close();
      }
    },
    true,
  );

  window.PedQuiz = {
    onPick(it) {
      if (P.asked || P.open || !it || !it.data || it.data.imp !== "RRY") return;
      if (blocked()) return; // يُعاد المحاولة مع حمل RRY التالي
      P.asked = true;
      // بعد لحظة حتى يكتمل مشهد الحمل
      setTimeout(() => {
        if (blocked()) {
          P.asked = false;
          return;
        }
        open();
      }, 350);
    },
    reset() {
      P.asked = false;
      if (P.open) close();
    },
    get open() {
      return P.open;
    },
  };
})();
