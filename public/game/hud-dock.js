/* ===== الشريط العلوي: «Unified Tactical Glass Dock» =====
   شريط زجاجي واحد متصل (أقصى عرض 1160px، ارتفاع 56px) بثلاث مناطق متوازنة (RTL):
   - اليمين: القائمة · مهام اليوم · المرحلة
   - الوسط: FOD (درع أحمر تنبيهي/أخضر آمن) + 3 علامات تصويب
   - اليسار: التسارع ×N · النقاط · حاوية الوقت (بشريط زمني سفلي يحمرّ تحت 20 ثانية)
   هذا الملف يضع الأيقونات (SVG متعددة التدرجات) ويحدّث الحالات البصرية فقط؛ القيم نفسها يكتبها game.js
   و progress-game.js كما كانت. التنسيق في hud-dock.css. */
(function () {
  "use strict";

  const svg = (vb, body) => '<svg viewBox="' + vb + '" aria-hidden="true" focusable="false">' + body + "</svg>";
  /* معرّفات التدرجات فريدة حتى لا تتعارض مع SVG أخرى في الصفحة */
  const ICONS = {
    tasks: svg(
      "0 0 24 24",
      '<defs><linearGradient id="hdTbF" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fde68a"/><stop offset=".55" stop-color="#d4a017"/><stop offset="1" stop-color="#8a6508"/></linearGradient>' +
        '<linearGradient id="hdTbP" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e6edf5"/></linearGradient>' +
        '<linearGradient id="hdTbC" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6ee7b7"/><stop offset="1" stop-color="#059669"/></linearGradient></defs>' +
        '<rect x="3.5" y="3" width="15" height="19" rx="2.2" fill="url(#hdTbF)" stroke="#5c4306" stroke-width=".8"/>' +
        '<rect x="5.3" y="5.6" width="11.4" height="14.6" rx="1" fill="url(#hdTbP)"/>' +
        '<rect x="7.6" y="1.6" width="6.8" height="3.6" rx="1.1" fill="#b8bfc7" stroke="#4b5563" stroke-width=".7"/>' +
        '<path d="M7.2 9h7.6M7.2 11.8h5.6M7.2 14.6h4.2" stroke="#94a3b8" stroke-width="1.1" stroke-linecap="round"/>' +
        '<circle cx="17.6" cy="17.4" r="4.6" fill="url(#hdTbC)" stroke="#ecfdf5" stroke-width="1.1"/>' +
        '<path d="M15.6 17.5l1.4 1.4 2.7-2.9" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
    ),
    stage: svg(
      "0 0 24 24",
      '<defs><linearGradient id="hdCapT" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c4b5fd"/><stop offset=".5" stop-color="#7c3aed"/><stop offset="1" stop-color="#3b0f8c"/></linearGradient>' +
        '<linearGradient id="hdCapB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6d28d9"/><stop offset="1" stop-color="#2e1065"/></linearGradient>' +
        '<linearGradient id="hdGold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fef08a"/><stop offset="1" stop-color="#d97706"/></linearGradient></defs>' +
        '<path d="M6 11.5v4.2c0 1.6 2.7 3 6 3s6-1.4 6-3v-4.2l-6 3z" fill="url(#hdCapB)" stroke="#1e0a4a" stroke-width=".7"/>' +
        '<path d="M12 4 1.6 9.2 12 14.4l10.4-5.2z" fill="url(#hdCapT)" stroke="#1e0a4a" stroke-width=".8" stroke-linejoin="round"/>' +
        '<path d="M12 9.2 19.6 11v5.2" fill="none" stroke="url(#hdGold)" stroke-width="1.2" stroke-linecap="round"/>' +
        '<path d="M18.6 16.2h2l.5 3.4h-3z" fill="url(#hdGold)" stroke="#92400e" stroke-width=".5"/>' +
        '<circle cx="12" cy="9.2" r="1.1" fill="#fde68a"/>',
    ),
    shield: svg(
      "0 0 24 24",
      '<defs><linearGradient id="hdShA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fca5a5"/><stop offset=".55" stop-color="#ef4444"/><stop offset="1" stop-color="#991b1b"/></linearGradient>' +
        '<linearGradient id="hdShS" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a7f3d0"/><stop offset=".55" stop-color="#10b981"/><stop offset="1" stop-color="#065f46"/></linearGradient></defs>' +
        '<path class="sh-b" d="M12 2.2 20 5.2v6.2c0 5-3.4 8.6-8 10.4C7.4 20 4 16.4 4 11.4V5.2z" stroke="#fff" stroke-opacity=".75" stroke-width="1"/>' +
        '<path class="sh-a" d="M12 7v6.2M12 16.2v.2" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>' +
        '<path class="sh-s" d="M8.4 12.2l2.4 2.4 4.8-5" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
    ),
    reticle: svg(
      "0 0 24 24",
      '<circle cx="12" cy="12" r="7.2" fill="none" stroke="currentColor" stroke-width="1.6"/>' +
        '<circle cx="12" cy="12" r="2.2" fill="currentColor"/>' +
        '<path d="M12 1.8v5M12 17.2v5M1.8 12h5M17.2 12h5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
    ),
    boost: svg(
      "0 0 24 24",
      '<defs><linearGradient id="hdBoG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff3b0"/><stop offset=".45" stop-color="#fbbf24"/><stop offset="1" stop-color="#b45309"/></linearGradient>' +
        '<radialGradient id="hdBoC" cx=".5" cy=".4" r=".6"><stop offset="0" stop-color="#3a2a08"/><stop offset="1" stop-color="#120b02"/></radialGradient>' +
        '<filter id="hdBoGl" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.1"/></filter></defs>' +
        '<path d="M8.3 1.5h7.4l5.2 5.2v7.4l-5.2 5.2H8.3l-5.2-5.2V6.7z" transform="translate(0 1.4)" fill="url(#hdBoG)" stroke="#7c4a03" stroke-width=".8"/>' +
        '<path d="M9.2 4.5h5.6l4 4v5.6l-4 4H9.2l-4-4V8.5z" transform="translate(0 .2)" fill="url(#hdBoC)"/>' +
        '<path d="M13 5.6 8.6 12.6h3l-1 5.4 4.8-7.4h-3.1z" fill="#fde047" filter="url(#hdBoGl)" opacity=".9"/>' +
        '<path d="M13 5.6 8.6 12.6h3l-1 5.4 4.8-7.4h-3.1z" fill="#fff7c2"/>',
    ),
    trophy: svg(
      "0 0 24 24",
      '<defs><linearGradient id="hdTrA" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff7c2"/><stop offset=".35" stop-color="#fcd34d"/><stop offset=".7" stop-color="#f59e0b"/><stop offset="1" stop-color="#92400e"/></linearGradient>' +
        '<linearGradient id="hdTrB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d97706"/><stop offset="1" stop-color="#78350f"/></linearGradient></defs>' +
        '<path d="M6 4.2H3.2v2.4c0 2.4 1.6 4.2 3.8 4.6M18 4.2h2.8v2.4c0 2.4-1.6 4.2-3.8 4.6" fill="none" stroke="url(#hdTrA)" stroke-width="1.8"/>' +
        '<path d="M5.8 2.6h12.4v5.6c0 3.8-2.8 6.6-6.2 6.6S5.8 12 5.8 8.2z" fill="url(#hdTrA)" stroke="#78350f" stroke-width=".7"/>' +
        '<path d="M10.4 14.4h3.2l.4 3.4h-4z" fill="url(#hdTrB)"/>' +
        '<rect x="7" y="17.6" width="10" height="3.6" rx=".9" fill="url(#hdTrB)" stroke="#451a03" stroke-width=".6"/>' +
        '<path d="M12 5l1.1 2.3 2.5.3-1.8 1.7.5 2.5L12 10.6l-2.3 1.2.5-2.5-1.8-1.7 2.5-.3z" fill="#fffbeb" stroke="#b45309" stroke-width=".5"/>',
    ),
    watch: svg(
      "0 0 24 24",
      '<defs><linearGradient id="hdWaM" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f1f5f9"/><stop offset=".45" stop-color="#94a3b8"/><stop offset="1" stop-color="#334155"/></linearGradient>' +
        '<radialGradient id="hdWaD" cx=".45" cy=".4" r=".7"><stop offset="0" stop-color="#1e293b"/><stop offset="1" stop-color="#020617"/></radialGradient></defs>' +
        '<rect x="10" y="1" width="4" height="2.6" rx=".8" fill="url(#hdWaM)"/>' +
        '<path d="M17.4 4.6l1.6-1.6 1.6 1.6-1.6 1.6z" fill="url(#hdWaM)"/>' +
        '<circle cx="12" cy="13.4" r="9" fill="url(#hdWaM)" stroke="#1e293b" stroke-width=".6"/>' +
        '<circle cx="12" cy="13.4" r="7" fill="url(#hdWaD)"/>' +
        '<path d="M12 7.6v1.4M12 17.8v1.4M6.2 13.4h1.4M16.4 13.4h1.4" stroke="#64748b" stroke-width="1"/>' +
        '<path d="M12 13.4V9.2" stroke="#fbbf24" stroke-width="1.6" stroke-linecap="round"/>' +
        '<path d="M12 13.4l3 1.8" stroke="#e2e8f0" stroke-width="1.2" stroke-linecap="round"/>' +
        '<circle cx="12" cy="13.4" r="1.1" fill="#fbbf24"/>',
    ),
  };

  const $ = (id) => document.getElementById(id);
  const S = { built: false, tMax: 0, last: 0 };

  function setIcon(host, html) {
    if (host && !host.querySelector("svg[data-hd]")) {
      host.innerHTML = html.replace("<svg ", '<svg data-hd="1" ');
    }
  }

  function build() {
    const hud = $("hud");
    if (!hud || !$("scbox") || !$("stg")) return false;
    S.built = true;
    document.documentElement.classList.add("hud-dock");
    // فواصل عمودية رفيعة بين المناطق
    ["a", "b"].forEach((k) => {
      if (!hud.querySelector(".hd-sep." + k)) {
        const s = document.createElement("i");
        s.className = "hd-sep " + k;
        s.setAttribute("aria-hidden", "true");
        hud.appendChild(s);
      }
    });
    // النقاط والوقت والتسارع: نستبدل الرسوم القديمة
    const sc = $("scbox");
    sc.querySelector("svg:not([data-hd])")?.remove();
    if (!sc.querySelector("svg[data-hd]")) sc.insertAdjacentHTML("afterbegin", ICONS.trophy.replace("<svg ", '<svg data-hd="1" '));
    const tm = $("tmbox");
    tm.querySelector("svg:not([data-hd])")?.remove();
    if (!tm.querySelector("svg[data-hd]")) tm.insertAdjacentHTML("afterbegin", ICONS.watch.replace("<svg ", '<svg data-hd="1" '));
    if (!tm.querySelector(".hd-tbar")) tm.insertAdjacentHTML("beforeend", '<i class="hd-tbar" aria-hidden="true"><b></b></i>');
    const cb = $("cbbox");
    if (cb) {
      cb.querySelector("svg:not([data-hd])")?.remove();
      if (!cb.querySelector("svg[data-hd]")) cb.insertAdjacentHTML("afterbegin", ICONS.boost.replace("<svg ", '<svg data-hd="1" '));
    }
    // FOD: درع قبل العنوان، وعلامات تصويب بدل السداسيات
    const fod = $("fod-col");
    if (fod) {
      const t = fod.querySelector(".fc-t");
      if (t && !t.querySelector("svg")) t.insertAdjacentHTML("afterbegin", ICONS.shield);
      fod.querySelectorAll(".fs").forEach((s) => {
        if (!s.querySelector("svg[data-hd]")) s.innerHTML = ICONS.reticle.replace("<svg ", '<svg data-hd="1" ');
      });
    }
    // أيقونتا المرحلة والمهام تُعاد كتابتهما حين يرسم game.js / progress-game.js الشارتين من جديد
    const fix = () => {
      setIcon(document.querySelector("#stg .sg-ico"), ICONS.stage);
      setIcon(document.querySelector("#mhud .mh-ico"), ICONS.tasks);
      const m = $("mhud");
      if (m) {
        const pips = m.querySelectorAll(".mh-pips i");
        const done = m.querySelectorAll(".mh-pips i.on").length;
        m.classList.toggle("all-done", pips.length > 0 && done === pips.length);
      }
    };
    fix();
    const mo = new MutationObserver(fix);
    mo.observe(hud, { childList: true, subtree: true });
    return true;
  }

  /* حالات تتغير مع اللعب: شريط الوقت، تنبيه FOD */
  function tick() {
    if (!S.built && !build()) return;
    const now = performance.now();
    if (now - S.last < 150) return;
    S.last = now;
    if (typeof time === "number") {
      if (typeof run !== "undefined" && !run && time >= S.tMax) S.tMax = time; // بداية وردية جديدة
      S.tMax = Math.max(S.tMax, time, 1);
      const bar = document.querySelector("#tmbox .hd-tbar b");
      if (bar) bar.style.transform = "scaleX(" + Math.max(0, Math.min(1, time / S.tMax)).toFixed(3) + ")";
    }
    const fod = $("fod-col");
    if (fod && typeof items !== "undefined") {
      const alert = items.some((i) => i.data && i.data.isFod && i.st === "floor");
      fod.classList.toggle("hd-alert", alert);
    }
  }
  function reset() {
    S.tMax = 0;
  }

  (function loop() {
    try {
      tick();
    } catch (e) {
      /* الشريط زينة: لا يوقف اللعبة إن فشل */
    }
    requestAnimationFrame(loop);
  })();

  window.HudDock = { icons: ICONS, reset, state: S };
})();
