/* لوحة رقم الطوارئ — عرض فقط.
   منطق الإدخال والتحقق يبقى في game.js (openCodePad / codePress / submitCode).
   هذا الملف يراقب #cp-disp و#cp-err و#cp-timer ويحوّلها إلى:
   خانات أرقام، شريط وقت متناقص، واهتزاز/توهج عند الخطأ أو النجاح. */
(function () {
  'use strict';
  const SLOTS = 8;
  const FULL_T = 20;
  const $ = id => document.getElementById(id);

  function slotsHtml(text) {
    const chars = Array.from(text || '').slice(0, SLOTS);
    while (chars.length < SLOTS) chars.push('•');
    const firstEmpty = chars.indexOf('•');
    return chars
      .map((c, i) => {
        const filled = c !== '•';
        const cls = 'cp-slot' + (filled ? ' f' : '') + (i === firstEmpty ? ' cur' : '') + (i === 3 ? ' gap' : '');
        return '<span class="' + cls + '">' + (filled ? c : '') + '</span>';
      })
      .join('');
  }

  function state(errText) {
    if (/✅|✓|confirmed|تم تأكيد/i.test(errText)) return 'ok';
    if (/✖|غير صحيح|incorrect|wrong/i.test(errText)) return 'bad';
    return '';
  }

  function seconds(timerText) {
    const m = /(\d+)/.exec(timerText || '');
    return m ? Number(m[1]) : FULL_T;
  }

  function init() {
    const disp = $('cp-disp');
    const err = $('cp-err');
    const timer = $('cp-timer');
    const pad = $('code-pad');
    const card = pad && pad.querySelector('.cp');
    const slots = card && card.querySelector('.cp-slots');
    const bar = card && card.querySelector('.cp-tbar i');
    if (!disp || !card || !slots) return;

    const syncDisp = () => {
      slots.innerHTML = slotsHtml(disp.textContent);
    };
    const syncErr = () => {
      const st = state(err ? err.textContent : '');
      card.classList.remove('bad', 'ok');
      if (st) {
        void card.offsetWidth; // إعادة تشغيل حركة الاهتزاز
        card.classList.add(st);
      }
    };
    const syncTimer = () => {
      const s = seconds(timer ? timer.textContent : '');
      if (bar) bar.style.transform = 'scaleX(' + Math.max(0, Math.min(1, s / FULL_T)) + ')';
      card.classList.toggle('late', s <= 5);
    };

    const watch = (el, fn) => {
      if (!el) return;
      new MutationObserver(fn).observe(el, { childList: true, characterData: true, subtree: true });
      fn();
    };
    watch(disp, syncDisp);
    watch(err, syncErr);
    watch(timer, syncTimer);
  }

  const api = { slotsHtml, state, seconds };
  if (typeof window !== 'undefined') {
    window.CodePadView = api;
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
