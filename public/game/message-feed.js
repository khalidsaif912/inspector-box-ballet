/* ===== شريط الرسائل الجانبي =====
   كانت الرسائل المؤقتة (toast) وفقاعات الشرح (showIntro بلا إيقاف) تظهر في وسط الشاشة فوق اللاعب وتحجب المشهد.
   الآن تظهر كبطاقات صغيرة شفافة في عمود على يسار الشاشة: تحت الشريط العلوي وفوق عصا التحكم.
   - حتى 3 بطاقات ظاهرة معاً، الأحدث في الأعلى، والأقدم يختفي حين تأتي رابعة.
   - الرسالة المكررة لا تُضاف مرة أخرى: تتجدد البطاقة نفسها مع عدّاد ×2.
   - مدة البقاء حسب طول النص، حتى يكفي وقت القراءة.
   - لا تلتقط اللمس (pointer-events: none) فلا تعيق اللعب.
   - إن ظهرت شارة في وسط الأعلى (المفتش، المخالفة، الذروة…) وتداخلت أفقياً مع العمود، ينزل العمود تحتها.
   ما يبقى في الوسط: الشارات القصيرة، والنوافذ التي توقف اللعب وتنتظر نقرة (showIntro مع hold). */
(function () {
  "use strict";

  const MAX = 3;
  const GAP = 8;
  // عناصر ثابتة نضع العمود تحتها (يسار الشاشة) وشارات الوسط التي قد تتقاطع معه
  const ABOVE = "#hud, #hud .hud-start, #hud .hud-end, #hud .hud-side, #fod-col, .top-btns, #stg";
  const CENTER = "#inspector-badge, #fire-banner, #jam-banner, #shift-chip, #smallfire-chip";

  let feed = null;
  const cards = [];

  function root() {
    if (feed) return feed;
    const anchor = document.getElementById("toast");
    const parent = (anchor && anchor.parentElement) || document.getElementById("stage") || document.body;
    feed = document.createElement("div");
    feed.id = "msg-feed";
    feed.setAttribute("role", "status");
    feed.setAttribute("aria-live", "polite");
    parent.appendChild(feed);
    return feed;
  }

  const visible = (e) => {
    if (!e || !e.offsetWidth) return false;
    const cs = getComputedStyle(e);
    return cs.display !== "none" && cs.visibility !== "hidden" && +cs.opacity > 0.05;
  };

  // يضع العمود تحت ما يعلوه على اليسار، وتحت شارات الوسط إن تقاطعت معه، وفوق عصا التحكم
  function place() {
    if (!feed || !cards.length) return;
    const pr = feed.parentElement.getBoundingClientRect();
    const fr = feed.getBoundingClientRect();
    const left = fr.left,
      right = fr.left + Math.max(fr.width, 160);
    let top = 0;
    const consider = (sel, needOverlap) =>
      document.querySelectorAll(sel).forEach((e) => {
        if (!visible(e)) return;
        const r = e.getBoundingClientRect();
        if (r.bottom > pr.top + pr.height * 0.55) return;
        if (r.right <= left + 2 || r.left >= right - 2) return; // لا يتقاطع أفقياً
        if (needOverlap && r.height > pr.height * 0.4) return;
        top = Math.max(top, r.bottom - pr.top);
      });
    consider(ABOVE, false);
    consider(CENTER, true);
    feed.style.top = Math.round(top + GAP) + "px";
    const joy = document.getElementById("joy");
    let bottom = pr.height * 0.22;
    if (visible(joy)) {
      const jr = joy.getBoundingClientRect();
      if (jr.right > left && jr.left < right) bottom = pr.bottom - jr.top + GAP;
    }
    feed.style.maxHeight = Math.max(90, pr.height - top - GAP - bottom) + "px";
    // على الشاشات القصيرة: لا نترك بطاقة مقصوصة — الأقدم يختفي حتى يتسع المكان لما بقي كاملاً
    while (cards.length > 1 && feed.scrollHeight > feed.clientHeight + 1) drop(cards[cards.length - 1], true, true);
  }

  function drop(c, fast, now) {
    const i = cards.indexOf(c);
    if (i < 0) return;
    cards.splice(i, 1);
    clearTimeout(c.timer);
    if (now) {
      c.el.remove();
      return;
    }
    c.el.classList.remove("on");
    c.el.classList.add("off");
    setTimeout(() => c.el.remove(), fast ? 160 : 320);
  }

  const plain = (html) => {
    const d = document.createElement("div");
    d.innerHTML = html;
    return (d.textContent || "").trim();
  };
  const life = (text, ms) => Math.max(ms || 0, Math.min(7500, 2600 + text.length * 45));

  /* إضافة رسالة. html: نص أو HTML (فقاعات الشرح تستخدم <b class="t"> عنواناً و <small> سطراً ثانوياً) */
  function push(html, col, ms, opt) {
    const box = root();
    const key = plain(html);
    if (!key) return;
    const same = cards.find((c) => c.key === key);
    if (same) {
      same.n++;
      same.count.textContent = "×" + same.n;
      same.el.classList.remove("bump");
      void same.el.offsetWidth;
      same.el.classList.add("bump");
      clearTimeout(same.timer);
      same.timer = setTimeout(() => drop(same), life(key, ms));
      return;
    }
    const el = document.createElement("div");
    el.className = "mf-card" + (opt && opt.rich ? " rich" : "");
    if (col) el.style.setProperty("--mf", col);
    const body = document.createElement("div");
    body.className = "mf-body";
    if (opt && opt.rich) body.innerHTML = html;
    else body.textContent = html;
    const count = document.createElement("i");
    count.className = "mf-n";
    count.dir = "ltr";
    el.append(body, count);
    box.prepend(el);
    const c = { el, key, n: 1, count, timer: 0 };
    cards.unshift(c);
    while (cards.length > MAX) drop(cards[cards.length - 1], true);
    requestAnimationFrame(() => {
      el.classList.add("on");
      place();
    });
    c.timer = setTimeout(() => drop(c), life(key, ms));
  }

  function clear() {
    cards.slice().forEach((c) => drop(c, true));
  }

  // إعادة الحساب: عند تغيّر المقاس، وبشكل خفيف أثناء ظهور البطاقات (الشارات تظهر وتختفي)
  addEventListener("resize", () => place(), { passive: true });
  setInterval(place, 300);

  /* عنصر ثابت أعلى العمود دائماً (مثل شارة «مخالفة سلامة قريبة منك») لا تزيحه الرسائل الجديدة */
  function pin(el) {
    root().appendChild(el);
    el.classList.add("mf-pin");
  }

  window.MsgFeed = { push, clear, place, cards, pin };
})();
