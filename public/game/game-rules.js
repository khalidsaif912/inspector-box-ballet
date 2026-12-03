(function (root) {
  const isExplosive = (division) => division === "1" || division.startsWith("1.");
  const is1_4S = (division) => division === "1.4S";
  const isLithium = (item) => item.imp === "RLI";

  // مصدر واحد: صفوف لوحة الرسم تُشتق من conflict نفسها فلا تختلف عنها أبداً.
  // مطابق لجدول الفرز المعلّق في مستودع الطيران العُماني ساتس للشحن (Segregation Chart, Including DGR 9.3.A):
  //   • X بين: 3+5.1 · 4.2+5.1 · 4.3+8، والفئة 1 (عدا 1.4S) مع 2.x و3 و4.x و5.x و8.
  //   • ملاحظة 1: بطاريات الليثيوم UN3480/UN3090 (Section IA/IB) بعيداً عن 1 (عدا 1.4S) و2.1 و3 و4.1 و5.1.
  //   • 1.4S خارج الجدول: لا تحتاج فصلاً عن أي شيء.
  const segregationPairs = new Set(["3+5.1", "4.2+5.1", "4.3+8"]);
  const lithiumSegregatesFrom = new Set(["2.1", "3", "4.1", "5.1"]);
  const classOneSegregatesFrom = new Set([
    "2.1",
    "2.2",
    "2.3",
    "3",
    "4.1",
    "4.2",
    "4.3",
    "5.1",
    "5.2",
    "8",
  ]);

  const rules = {
    startAt: 12,
    // الرافعة المتهورة تعبر ثلاث مرات في الجولة، وفي كل مرة تُسقط جسماً غريباً بشكل مختلف.
    trips: 3,
    startAts: [12, 52, 92],
    speed: 12,
    turnDuration: 1.5,
    turnRadius: 2,
    fodZoneX: -3.1,
    fodReward: 50,
    fearDuration: 4,
    fearSpeed: 0.6,
    reset() {
      return {
        elapsed: 0,
        active: false,
        done: false,
        x: -46,
        lane: 3,
        turn: 0,
        turned: false,
        dropped: false,
        hit: false,
        trip: 0,
        trips: rules.trips,
        dz: 0,
      };
    },
    // تفادي العوائق: الرافعة المتهورة تنحرف جانبياً عن المفتش والرافعة التي يقودها اللاعب
    // obstacles: [{x, z, r}] — r نصف قطر العائق. تعيد إزاحة z الحالية بعد التنعيم.
    dodgeClear: 2.2,
    dodgeAhead: 14,
    dodgeRate: 8,
    laneMin: -4,
    laneMax: 8.5,
    // مسافة التلامس مع اللاعب (touches)، واللاعب عائق تتفاداه بهامش أوسع منها
    touchRadius: 2.3,
    playerR: 0.75,
    playerObstacle(x, z) {
      return { x, z, r: rules.playerR };
    },
    dodge(state, dt, obstacles) {
      if (!state.active) {
        state.dz = 0;
        return 0;
      }
      const p = rules.position(state);
      const z0 = p.z - (state.dz || 0);
      let target = 0;
      for (const o of obstacles || []) {
        const ahead = o.x - p.x;
        if (ahead < -(2.6 + (o.r || 0)) || ahead > rules.dodgeAhead) continue;
        const need = (o.r || 0) + rules.dodgeClear;
        const curZ = z0 + target;
        if (Math.abs(o.z - curZ) >= need) continue;
        // الجهة البعيدة عن العائق، والعكس إن خرجت عن حدود الممر
        // الجهة تُحسب من الموضع الفعلي (مع الإزاحة الحالية) كي لا تتأرجح عند تطابق الممر مع العائق
        let side = (target === 0 ? p.z : curZ) >= o.z ? 1 : -1;
        let goal = o.z + side * need;
        if (goal < rules.laneMin || goal > rules.laneMax) {
          side = -side;
          goal = o.z + side * need;
        }
        target = Math.max(rules.laneMin, Math.min(rules.laneMax, goal)) - z0;
      }
      const cur = state.dz || 0;
      const step = rules.dodgeRate * dt;
      state.dz = cur + Math.max(-step, Math.min(step, target - cur));
      return state.dz;
    },
    advance(state, dt, playerZ) {
      const result = { drop: false, entered: false, trip: state.trip || 0 };
      if (state.done) return result;
      state.elapsed += dt;
      if (!state.active) {
        const at = rules.startAts[state.trip || 0] !== undefined ? rules.startAts[state.trip || 0] : rules.startAt;
        if (state.elapsed < at) return result;
        state.active = true;
        state.lane = Math.max(-2, Math.min(6, playerZ));
        result.entered = true;
      }
      if (state.x < 0) state.x = Math.min(0, state.x + rules.speed * dt);
      else if (!state.turned) {
        state.turn = Math.min(rules.turnDuration, state.turn + dt);
        if (!state.dropped && state.turn >= rules.turnDuration / 2) {
          state.dropped = true;
          result.drop = true;
        }
        if (state.turn >= rules.turnDuration) state.turned = true;
      } else state.x += rules.speed * dt;
      if (state.x > rules.outsideX) {
        state.active = false;
        if ((state.trip || 0) < (state.trips || 1) - 1) {
          // تجهيز العبور التالي
          state.trip = (state.trip || 0) + 1;
          state.x = -rules.outsideX;
          state.turn = 0;
          state.turned = false;
          state.dropped = false;
          state.hit = false;
          state.dz = 0;
        } else state.done = true;
      }
      return result;
    },
    // تدخل من باب الرصيف في الجدار الأيسر وتخرج من باب الجدار الأيمن (z = doorZ)، لا من الجدار نفسه:
    // تبدأ خارج المبنى عند −outsideX، وبين doorIn و doorOut من الجدار تنتقل بنعومة بين محور الباب وممرها.
    outsideX: 46,
    doorZ: 6,
    doorIn: 27,
    doorOut: 34,
    doorBlend(x) {
      const t = Math.max(0, Math.min(1, (Math.abs(x) - rules.doorIn) / (rules.doorOut - rules.doorIn)));
      return t * t * (3 - 2 * t);
    },
    position(state) {
      const angle = (state.turn / rules.turnDuration) * Math.PI * 2;
      const turning = state.x === 0 && !state.turned;
      const x = state.x + (turning ? Math.sin(angle) * rules.turnRadius : 0);
      const lane = state.lane + (state.dz || 0) + (turning ? (1 - Math.cos(angle)) * rules.turnRadius : 0);
      if (turning) return { x, z: lane, yaw: Math.PI / 2 + angle };
      const w = rules.doorBlend(x);
      const z = lane + (rules.doorZ - lane) * w;
      // اتجاه المقدمة يتبع ميل المسار أثناء الانعطاف نحو الباب أو منه
      const h = 0.05,
        dw = (rules.doorBlend(x + h) - rules.doorBlend(x - h)) / (2 * h);
      return { x, z, yaw: Math.PI / 2 - Math.atan((rules.doorZ - lane) * dw) };
    },
    touches(ax, az, bx, bz, px, pz) {
      const dx = bx - ax,
        dz = bz - az,
        length = dx * dx + dz * dz;
      const t = length ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / length)) : 0;
      return Math.hypot(px - ax - dx * t, pz - az - dz * t) < rules.touchRadius;
    },
    reward(isFod, zone) {
      return isFod && zone === "fod" ? rules.fodReward : 0;
    },
    movementMultiplier(remaining) {
      return remaining > 0 ? rules.fearSpeed : 1;
    },
    conflict(a, b) {
      const da = a && a.div,
        db = b && b.div;
      if (!da || !db || da === db) return false;
      if (is1_4S(da) || is1_4S(db)) return false;
      if (isExplosive(da) || isExplosive(db)) {
        const other = isExplosive(da) ? db : da;
        if (isExplosive(other)) return true;
        if (other === "9") return isLithium(isExplosive(da) ? b : a);
        return classOneSegregatesFrom.has(other);
      }
      if (isLithium(a) && db !== "9") return lithiumSegregatesFrom.has(db);
      if (isLithium(b) && da !== "9") return lithiumSegregatesFrom.has(da);
      const key = da < db ? da + "+" + db : db + "+" + da;
      return segregationPairs.has(key);
    },
  };
  const emergency = {
    code: "24352888",
    musterX: 31,
    musterZ: 3.2,
    musterHX: 2.4,
    musterHZ: 2,
    codePoints: 80,
    positionPoints: 20,
    correct(value) {
      return String(value) === emergency.code;
    },
    inMuster(x, z) {
      return (
        Math.abs(x - emergency.musterX) <= emergency.musterHX &&
        Math.abs(z - emergency.musterZ) <= emergency.musterHZ
      );
    },
  };
  rules.emergency = emergency;
  // أسرار اللعبة: الرافعة تحمل الطرود — قواعد مشتركة صرفة بلا واجهة
  const forklift = {
    reach: 4.6,
    forkOffset: 2.85,
    carryY: 0.88,
    driveSpeed: 9.8,
    halfX: 2.06,
    halfZ: 1.04,
    nearest(list, x, z) {
      let best = null,
        bd = forklift.reach;
      for (const it of list) {
        const d = Math.hypot(it.x - x, it.z - z);
        if (d < bd) {
          bd = d;
          best = it;
        }
      }
      return best;
    },
    forkX(x, yaw) {
      return x + Math.sin(yaw) * forklift.forkOffset;
    },
    forkZ(z, yaw) {
      return z + Math.cos(yaw) * forklift.forkOffset;
    },
  };
  rules.forklift = forklift;
  // مراجع الحمل: عند إتلاف طرد يجب ألا يبقى أي مرجع (محمول أو في منتصف الرفع)
  // يشير إليه، وإلا صار طرداً شبحاً يُسقط أو يشغل خانة حاوية وهو غير مرئي.
  const hold = {
    forget(item, state) {
      const held = state && state.held === item ? null : (state ? state.held : null);
      const lifting = state && state.lifting === item ? null : (state ? state.lifting : null);
      return { held, lifting };
    },
  };
  rules.hold = hold;
  // لوحة المتصدرين المحلية: أي شكل غير متوقع في التخزين يُعامل كلوحة فارغة
  // بدل إسقاط شاشة النتائج، مع الإبقاء على كل صفوف سليمة موجودة.
  const board = {
    top(raw, limit = 5) {
      if (!Array.isArray(raw)) return [];
      const clean = [];
      for (const entry of raw) {
        const s = Number(entry && entry.s);
        if (!Number.isFinite(s) || s <= 0) continue;
        clean.push({ s: Math.round(s), d: entry && typeof entry.d === "string" ? entry.d : "" });
      }
      clean.sort((a, b) => b.s - a.s);
      return clean.slice(0, Math.max(1, limit));
    },
  };
  rules.board = board;

  // ===== اقتصاد الوردية (قيم مطابقة تماماً لما في game.js) =====
  const COMBO_MAX = 5, CHAIN_FROM = 4, CHAIN_STEP = 5, CHAIN_CAP = 40;
  const STREAK_WINDOW = 7, STREAK_WINDOW_AFTER = 5.5;
  const SORT_BASE = { hazardous: 25, regular: 10 };
  const PENALTY = { conflict: 35, mismatch: 15 };
  const CRIT = { bonus: 75, penalty: 40, time: 18, chillTimeBonus: 5 };
  const FATIGUE = [
    { until: 2000, k: 1 },
    { until: 4000, k: 2 / 3 },
    { until: 6000, k: 1 / 3 },
  ];
  const economy = {
    comboMax: COMBO_MAX,
    critBonus: CRIT.bonus,
    critPenalty: CRIT.penalty,
    critTime: CRIT.time,
    streakWindow(stage) {
      return stage === 1 ? STREAK_WINDOW : STREAK_WINDOW_AFTER;
    },
    // الكومبو يتبع السلسلة: كل 3 فرزات متتالية ترفع المضاعف حتى 5
    comboAfter(streak) {
      return Math.min(COMBO_MAX, 1 + Math.floor(streak / 3));
    },
    // نقاط الفرز الصحيح: أساس المادة الخطرة/العادية × الكومبو × مضاعف الحمّى
    sortReward(fields) {
      const base = fields.isHz ? SORT_BASE.hazardous : SORT_BASE.regular;
      return base * fields.combo * (fields.fever ? 2 : 1);
    },
    // مكافأة السلسلة الطويلة تبدأ بعد 4 فرزات متتالية
    chainBonus(streak) {
      return streak > CHAIN_FROM ? Math.min(CHAIN_CAP, (streak - CHAIN_FROM) * CHAIN_STEP) : 0;
    },
    penalty(conflict) {
      return conflict ? PENALTY.conflict : PENALTY.mismatch;
    },
    // ===== الإرهاق: مكافآت الوقت تتناقص مع النقاط فتنتهي الوردية حتماً =====
    // حتى 2000: كاملة · حتى 4000: الثلثان · حتى 6000: الثلث · بعدها: لا وقت إضافي (النقاط تستمر)
    fatigueSteps: FATIGUE.map((f) => ({ until: f.until, k: f.k })),
    fatigue(score) {
      const s = Number(score) || 0;
      for (const f of FATIGUE) if (s < f.until) return f.k;
      return 0;
    },
    // الوقت الفعلي لمكافأة أساسها base ثانية عند هذه النقاط
    timeGain(base, score) {
      return Math.max(0, Math.round((Number(base) || 0) * economy.fatigue(score)));
    },
    // ===== ضغط الذروة من 5000 نقطة: حزام أسرع، طرود أكثر، مبرّدة بمؤقت وتجميد أكثر، والخطأ يكلّف وقتاً =====
    overload: { from: 5000, belt: 1.2, spawn: 0.8, critChance: 0.75, freezerBoost: 2.5, mistakeTime: 5 },
    isOverload(score) {
      return (Number(score) || 0) >= economy.overload.from;
    },
    // نتيجة صندوق المفاجآت حسب رقم عشوائي في [0,1)
    mystery(r) {
      if (r < 0.25) return { kind: "time", amount: 12 };
      if (r < 0.5) return { kind: "score", amount: 60 };
      if (r < 0.7) return { kind: "combo", amount: COMBO_MAX };
      if (r < 0.85) return { kind: "slow", amount: 8 };
      return { kind: "timeLoss", amount: 6 };
    },
  };
  rules.economy = economy;

  // ===== الهندسة المكانية: الحزام والحاويات والمراحل =====
  const BH = 0.675, SLOT_PITCH = 1.37, SLOT_Y = 1.24, SLOT_Z = -8.6;
  const BELT_SPAWN = { x: -22.5, y: 0.74 + BH, z: 12 };
  const STAGE_AT = [0, 0, 150, 350, 650];
  const STAGE_BELT = [0, 1.4, 1.8, 2.3, 2.8];
  const FEVER_BOOST = 1.15;
  const layout = {
    beltSpawn() {
      return { x: BELT_SPAWN.x, y: BELT_SPAWN.y, z: BELT_SPAWN.z };
    },
    // سرعة الحزام بحسب المرحلة، مضروبة في مضاعف الحمّى أثناءها
    beltSpeed(stage, fever) {
      return STAGE_BELT[stage] * (fever ? FEVER_BOOST : 1);
    },
    // موضع الطرد داخل الحاوية رقم i (نفس صفوف/أعمدة الحاوية)
    containerSlot(zone, i) {
      const rows = zone.cap / zone.cols;
      return {
        x: zone.x + ((i % zone.cols) - (zone.cols - 1) / 2) * SLOT_PITCH,
        y: SLOT_Y,
        z: SLOT_Z + (Math.floor(i / zone.cols) - (rows - 1) / 2) * SLOT_PITCH,
      };
    },
    // المرحلة التالية بعد تجاوز عتبة نقاطها
    stageForScore(stage, score) {
      return stage < 4 && score >= STAGE_AT[stage + 1] ? stage + 1 : stage;
    },
    stageThresholds() {
      return STAGE_AT.slice();
    },
    stageProgress(stage, score) {
      if (stage >= 4) return { shown: score, cap: score, percent: 100 };
      const cap = STAGE_AT[stage + 1], base = STAGE_AT[stage];
      const shown = Math.min(score, cap);
      return { shown, cap, percent: Math.max(0, Math.min(100, ((shown - base) / (cap - base)) * 100)) };
    },
  };
  rules.layout = layout;

  // ===== قرار وضع الطرد في حاوية (منطق خالص بلا رسائل ولا مشهد) =====
  const placement = {
    // يعيد: ok (صحيح) أو conflict (مخالفة جسيمة تستحق العقوبة الكبرى)
    // أو reject عند وضع مادة خطرة في منطقة شحن عادي.
    decide(zone, item, placedItems) {
      const list = placedItems || [];
      // طرد CAO لا يُحمّل على أي رحلة في هذه اللعبة (كل الرحلات ركاب)
      if (item && item.cao) return { ok: false, conflict: true, reason: "cao-pax" };
      if (zone && zone.hz) {
        if (!item.isHz) return { ok: false, conflict: true, reason: "hazardous-only" };
        for (const other of list) {
          if (rules.conflict(item, other.data || other)) {
            return { ok: false, conflict: true, reason: "iata-conflict" };
          }
        }
        return { ok: true, conflict: false, reason: "" };
      }
      if (zone && zone.k === item.t) return { ok: true, conflict: false, reason: "" };
      return item.isHz
        ? { ok: false, conflict: true, reason: "hazardous-in-general" }
        : { ok: false, conflict: false, reason: "wrong-zone" };
    },
  };
  rules.placement = placement;

  // ===== شحنة CAO (Cargo Aircraft Only): طائرات الشحن فقط =====
  // جدول الرحلات في اللعبة كله ركاب، لذلك أي طرد يحمل ملصق CAO ممنوع تحميله
  // ويجب رفضه عند الفحص. القرار والسبب يُحسبان هنا فقط، والواجهة تعرضهما.
  const cao = {
    label: "CAO",
    // حسب IATA DGR العامة (لا استثناءات شركة طيران بعينها؛ المستودع يخدم كل الشركات):
    //   RPG 2.3 غازات سامة: معظمها ممنوع على طائرات الركاب.
    //   RLI UN3480 بطاريات ليثيوم أيون منفصلة (Section IA/IB): طائرات الشحن فقط منذ 2016.
    // ROX 5.1 و RRY 7 مسموحة على طائرات الركاب ضمن حدود الكمية/مؤشر النقل، فليست CAO.
    codes: ["RPG", "RLI"],
    flights: [
      { id: "WY412", from: "MCT", to: "DXB", pax: true },
      { id: "WY608", from: "MCT", to: "KHI", pax: true },
      { id: "WY231", from: "MCT", to: "BOM", pax: true },
    ],
    answer: "reject",
    reward: 45,
    penalty: 30,
    // المفتش يسأل عن شحنات CAO مرة واحدة فقط في الوردية الواحدة
    maxAsks: 1, // سؤال CAO واحد في الوردية (قرار المستخدم 30/11)
    isCao(imp) {
      return cao.codes.indexOf(imp) >= 0;
    },
    flightFor(seed) {
      const n = Math.abs(Math.floor(Number(seed) || 0));
      return cao.flights[n % cao.flights.length];
    },
    // قبول/رفض الطرد على رحلة محددة: رحلة ركاب ⇒ رفض إلزامي
    decide(item, flight) {
      if (!item || !item.cao) return { accept: true, code: "ok", reason: "" };
      if (flight && !flight.pax) return { accept: true, code: "cao-cargo", reason: "cargo-aircraft" };
      return { accept: false, code: "cao-pax", reason: "cargo-aircraft-only" };
    },
    correct(option) {
      return option === cao.answer;
    },
    hasCargoFlights() {
      return cao.flights.some((f) => !f.pax);
    },
  };
  rules.cao = cao;

  // ===== جدول الفرز IATA DGR 9.3.A: صفوف اللوحة تُشتق من نفس قاعدة conflict =====
  // فيستحيل أن تختلف اللوحة المعروضة عن منطق الفرز الفعلي.
  const hazardCodes = [
    { imp: "RGX", cls: "1.3G" },
    { imp: "RXS", cls: "1.4S" },
    { imp: "RFG", cls: "2.1" },
    { imp: "RNG", cls: "2.2" },
    { imp: "RPG", cls: "2.3" },
    { imp: "RFL", cls: "3" },
    { imp: "RFS", cls: "4.1" },
    { imp: "RSC", cls: "4.2" },
    { imp: "RFW", cls: "4.3" },
    { imp: "ROX", cls: "5.1" },
    { imp: "ROP", cls: "5.2" },
    { imp: "RPB", cls: "6.1" },
    { imp: "RIS", cls: "6.2" },
    { imp: "RRY", cls: "7" },
    { imp: "RCM", cls: "8" },
    { imp: "RLI", cls: "9" },
    { imp: "RMD", cls: "9" }
  ];
  const segregation = {
    edition: "IATA DGR 67th Edition — 2026",
    table: "Table 9.3.A · Oman Air SATS",
    codes: hazardCodes,
    rows: hazardCodes.map((c) => ({
      imp: c.imp,
      cls: c.cls,
      x: hazardCodes
        .filter((o) => o.imp !== c.imp && rules.conflict({ div: c.cls, imp: c.imp }, { div: o.cls, imp: o.imp }))
        .map((o) => o.imp)
    }))
  };
  rules.segregation = segregation;

  // ===== لغز خطة تحميل ULD (200 نقطة): رحلة ركاب ومنصة 3×3 =====
  // يُفتح اختيارياً من محطة ULD الثابتة يسار المستودع، والمكافأة مرة واحدة في الوردية.
  // تسع شحنات: ضع كل شحنة مسموحة في خانة بحيث لا تتجاور (جنباً إلى جنب، لا قطرياً) شحنتان متعارضتان.
  // المرجع الوحيد: IATA DGR 67 (2026) الجدول 9.3.A (rules.conflict) — صُوِّر وطوبِق خلية بخلية في 29 نوفمبر 2026.
  // لذلك يضم اللغز فقط الفئات الواردة في الجدول: 1 (عدا 1.4S)، 2.1، 2.2، 2.3، 3، 4.1، 4.2، 4.3، 5.1، 5.2، 8،
  // و9 لبطاريات الليثيوم (9.3.2.1.3). أُبعدت 1.4S و6.1 و6.2 و7 وباقي الفئة 9 (الملاحظة 2 تحت الجدول)
  // وكل الشحنات غير الخطرة (أغذية، حيوانات، رفات...) لأن الجدول لا يحكمها.
  // والرحلة ركاب: أي شحنة CAO تُنزَّل (Off-load) ولا تُحمَّل. اللوحة لا تكتب CAO — على اللاعب أن يعرفها من الكود.
  // ومن نفس الصفحة 9.3.2.2.1: لا يُسمح على طائرة الركاب إلا بمتفجرات 1.4S، فالمتفجرات 1.3G تُنزَّل أيضاً.
  const uld = (() => {
    const COLS = 3,
      ROWS = 3,
      CELLS = COLS * ROWS;
    // شحنات خاصة (IATA Special Handling Codes) تظهر عشوائياً بجانب البضائع الخطرة.
    // sp يميّز أنواع الحيوانات الحية (كلها AVI) لأن بعضها لا يجاور بعضاً.
    // جدول الشحنات الخاصة محفوظ كمرجع لكنه خارج اللغز حالياً: الجدول 9.3.A لا يغطيها (انظر pools).
    const special = [
      { imp: "HUM", div: "", kind: "hum" }, // رفات بشري في تابوت
      { imp: "EAT", div: "", kind: "food" }, // أغذية للاستهلاك البشري
      { imp: "PEM", div: "", kind: "food" }, // لحوم
      { imp: "PEP", div: "", kind: "food" }, // فواكه وخضروات
      { imp: "PES", div: "", kind: "food" }, // أسماك ومأكولات بحرية
      { imp: "AVI", div: "", kind: "avi", sp: "dog" },
      { imp: "AVI", div: "", kind: "avi", sp: "cat" },
      { imp: "AVI", div: "", kind: "avi", sp: "bird" },
      { imp: "AVI", div: "", kind: "avi", sp: "fish" },
      { imp: "AVI", div: "", kind: "avi", sp: "lab" }, // حيوانات مختبر
      { imp: "HEG", div: "", kind: "heg" }, // بيض مُخصَّب للتفقيس
      { imp: "FIL", div: "", kind: "fil" }, // أفلام غير مُحمَّضة
      { imp: "LHO", div: "", kind: "lho" }, // أعضاء بشرية حية / دم
      { imp: "ICE", div: "9", kind: "dg" }, // ثلج جاف UN1845
      { imp: "RCL", div: "2.2", kind: "dg" }, // سوائل مبرّدة (Cryogenic)
      { imp: "PEF", div: "", kind: "per" }, // زهور
      { imp: "PIL", div: "", kind: "per" }, // أدوية
      { imp: "VAL", div: "", kind: "val" }, // بضائع ثمينة
    ];
    // جدول تخزين البضائع الخطرة والشحنات الخاصة المعتمد على IATA DGR 9.3 و AHM:
    // كل زوج هنا يجب ألا يتجاور على المنصة (أي علامة في الجدول: ● مسافة 1 م، ✖ ULD مختلف، ✖✖ عنبر مختلف).
    const FOOD = new Set(["EAT", "PEM", "PEP", "PES"]);
    const group = (imp) => (FOOD.has(imp) ? "EAT" : imp);
    // جدول الطيران العُماني ساتس للشحن (الأعمدة FIL · HUM · EAT · HEG · AVI) + DGR 9.3.11 للسموم والمعدية:
    // ملصق الفرز المعتمد (Transom Segregation Poster): الأعمدة FIL · HUM · EAT · HEG · AVI · LHO والمشع 7 والثلج الجاف والسوائل المبرّدة
    const SEP = {
      RRY: ["FIL", "HEG", "AVI", "LHO"], // 7: ملاحظة 3 مع الأفلام، و4 مع البيض والحيوانات والأعضاء الحية
      ICE: ["AVI", "HEG"], // ملاحظة 7
      RCL: ["AVI", "HEG"], // ملاحظة 7
      HUM: ["EAT", "AVI", "LHO"], // ملاحظة 5
    };
    const sepReason = { RRY: "rry", ICE: "ice", RCL: "rcl", HUM: "hum" };
    const neighbors = (i) => {
      const r = Math.floor(i / COLS),
        c = i % COLS,
        out = [];
      if (r > 0) out.push(i - COLS);
      if (r < ROWS - 1) out.push(i + COLS);
      if (c > 0) out.push(i - 1);
      if (c < COLS - 1) out.push(i + 1);
      return out;
    };
    // سبب تعارض شحنتين متجاورتين، أو "" إن كانتا آمنتين
    const clash = (a, b) => {
      if (!a || !b) return "";
      const ga = group(a.imp),
        gb = group(b.imp);
      for (const [x, y] of [
        [a.imp, gb],
        [b.imp, ga],
      ])
        if (SEP[x] && SEP[x].indexOf(y) >= 0) return sepReason[x];
      // الحيوانات الحية والأغذية: مسافة متر على الأقل
      if ((ga === "AVI" && gb === "EAT") || (gb === "AVI" && ga === "EAT")) return "avi-food";
      if (ga === "AVI" && gb === "AVI") {
        // حيوانات المختبر منفصلة عن غيرها، والقطط والكلاب بعيدة عن نظر بعضها (IATA LAR)
        if ((a.sp === "lab") !== (b.sp === "lab")) return "avi-lab";
        if ((a.sp === "cat" && b.sp === "dog") || (a.sp === "dog" && b.sp === "cat")) return "avi-pets";
      }
      if (a.div && b.div && rules.conflict(a, b)) return "iata";
      return "";
    };
    const same = (a, b) => a.imp === b.imp && (a.sp || "") === (b.sp || "");
    // هل الفئة واردة في الجدول 9.3.A؟ (الملاحظة 2: 1.4S و6 و7 و9 عدا الليثيوم ليست فيه)
    const inTable = (c) => {
      const d = c.cls;
      if (is1_4S(d)) return false;
      if (isExplosive(d)) return true;
      if (d === "9") return isLithium(c);
      return !(d.startsWith("6") || d === "7");
    };
    // 9.3.2.2.1: على طائرة الركاب لا متفجرات إلا 1.4S
    const caoOnPax = (c) => rules.cao.codes.indexOf(c.imp) >= 0 || (isExplosive(c.cls) && !is1_4S(c.cls));
    const fact = (n) => (n <= 1 ? 1 : n * fact(n - 1));
    // أوزان السحب: الفئات التي يتعارض بعضها مع بعض على طائرة الركاب (3↔5.1، 4.2↔5.1، 4.3↔8) أكثر ظهوراً
    const WEIGHT = { ROX: 3, RFL: 2, RSC: 2, RFW: 2, RCM: 2 };
    const MAX_SAME = 3;
    // عدّ الحلول (حتى cap) بتعبئة الخانات بالترتيب وفحص الجار الأيسر والعلوي
    const countSolutions = (pieces, cap) => {
      const lim = cap || 1e9;
      const k = pieces.length,
        board = new Array(CELLS).fill(null),
        used = new Array(k).fill(false);
      let found = 0;
      const fits = (i, p) => {
        const c = i % COLS;
        if (c > 0 && board[i - 1] && clash(board[i - 1], p)) return false;
        if (i >= COLS && board[i - COLS] && clash(board[i - COLS], p)) return false;
        return true;
      };
      const go = (i, blanks) => {
        if (found >= lim) return;
        if (i === CELLS) {
          found++;
          return;
        }
        if (blanks > 0) go(i + 1, blanks - 1);
        for (let j = 0; j < k; j++) {
          if (used[j] || !fits(i, pieces[j])) continue;
          // شحنات متطابقة الكود متماثلة: لا نكرر نفس الترتيب
          let dup = false;
          for (let q = 0; q < j; q++) if (!used[q] && same(pieces[q], pieces[j])) dup = true;
          if (dup) continue;
          used[j] = true;
          board[i] = pieces[j];
          go(i + 1, blanks);
          board[i] = null;
          used[j] = false;
        }
      };
      go(0, CELLS - k);
      return found;
    };
    // شحنات الملصق الخاصة التي تدخل اللغز (الفرز حسب الجدول: HUM · EAT · AVI · HEG · FIL · LHO + ICE · RCL · RRY)
    const specialPool = () => [
      { imp: "HUM", div: "", kind: "hum" },
      { imp: "EAT", div: "", kind: "food" },
      { imp: "AVI", div: "", kind: "avi", sp: "dog" },
      { imp: "AVI", div: "", kind: "avi", sp: "cat" },
      { imp: "AVI", div: "", kind: "avi", sp: "bird" },
      { imp: "AVI", div: "", kind: "avi", sp: "lab" },
      { imp: "HEG", div: "", kind: "heg" },
      { imp: "FIL", div: "", kind: "fil" },
      { imp: "LHO", div: "", kind: "lho" },
      { imp: "ICE", div: "9", kind: "dg" },
      { imp: "RCL", div: "2.2", kind: "dg" },
      { imp: "RRY", div: "7", kind: "dg" },
    ];
    // ثلاث مراحل: الأولى مبسّطة (بلا CAO، أقل شحنات، تعارضات واضحة) والثانية والثالثة أصعب
    const LEVELS = [
      null,
      { n: 6, cao: 0, seconds: 120, reward: 100, maxRatio: 0.4, minClashes: 3, spec: [2, 3], fail: 30, quit: 15 },
      { n: 7, cao: 1, seconds: 100, reward: 200, maxRatio: 0.08, minClashes: 5, spec: [2, 4], fail: 60, quit: 30 },
      { n: 8, cao: 1, seconds: 90, reward: 300, maxRatio: 0.012, minClashes: 8, spec: [3, 5], fail: 90, quit: 45 },
    ];
    const api = {
      COLS,
      ROWS,
      CELLS,
      neighbors,
      clash,
      countSolutions,
      levels: LEVELS,
      seconds: 90,
      rewardFor: (lv) => LEVELS[Math.max(1, Math.min(3, lv | 0))].reward,
      secondsFor: (lv) => LEVELS[Math.max(1, Math.min(3, lv | 0))].seconds,
      failFor: (lv) => LEVELS[Math.max(1, Math.min(3, lv | 0))].fail,
      quitFor: (lv) => LEVELS[Math.max(1, Math.min(3, lv | 0))].quit,
      timeBonus: 15,
      wrongSubmit: 12, // ثوانٍ تُخصم من مهلة اللغز عند تأكيد خطة خاطئة
      // صعوبة مضمونة: الحلول موجودة دائماً لكنها أقل من 1.2% من كل الترتيبات الممكنة
      maxRatio: 0.012,
      minClashes: 8,
      // كل الترتيبات الممكنة لـ k شحنة في 9 خانات = 9! / (خانات فارغة)!
      arrangements(k) {
        let n = 1;
        for (let i = CELLS; i > CELLS - k; i--) n *= i;
        return n;
      },
      // الترتيبات المختلفة فعلاً حين تتكرر شحنات من نفس الفئة (طردان 5.1 متماثلان لا يُعدّان ترتيبين)
      arrangementsOf(pieces) {
        const m = {};
        pieces.forEach((p) => (m[p.imp + (p.sp || "")] = (m[p.imp + (p.sp || "")] || 0) + 1));
        let n = api.arrangements(pieces.length);
        for (const k in m) n /= fact(m[k]);
        return n;
      },
      specialPool,
      pools() {
        const seen = new Set();
        const allowed = [],
          cao = [];
        for (const c of hazardCodes) {
          if (seen.has(c.imp) || !inTable(c)) continue;
          seen.add(c.imp);
          (caoOnPax(c) ? cao : allowed).push({ imp: c.imp, div: c.cls, kind: "dg" });
        }
        return { allowed, special: specialPool(), cao };
      },
      clashCount(pieces) {
        let n = 0;
        for (let i = 0; i < pieces.length; i++)
          for (let j = i + 1; j < pieces.length; j++) if (clash(pieces[i], pieces[j])) n++;
        return n;
      },
      // يبني 9 شحنات: 1–2 منها CAO والباقي يجب تحميله. يُعاد البناء حتى تكون الخطة صعبة وقابلة للحل.
      // الجدول 9.3.A فيه ثلاثة تعارضات فقط بين الفئات المسموحة على طائرة الركاب، لذلك قد تتكرر الفئة
      // (حتى 3 طرود منها) كما على منصة حقيقية، فيصعب اللغز دون اختراع تعارضات غير موجودة في الجدول.
      build(rng, level) {
        const rnd = typeof rng === "function" ? rng : Math.random;
        const L = LEVELS[Math.max(1, Math.min(3, level | 0 || 3))];
        const { allowed, special, cao } = api.pools();
        const pickAt = (bag) => bag.splice(Math.floor(rnd() * bag.length) % bag.length, 1)[0];
        const dg = [];
        allowed.forEach((p) => {
          for (let i = 0; i < (WEIGHT[p.imp] || 1); i++) dg.push(p);
        });
        let best = null,
          loose = null;
        for (let tries = 0; tries < 900 && !best; tries++) {
          const nSpec = L.spec[0] + Math.floor(rnd() * (L.spec[1] - L.spec[0] + 1));
          const load = [],
            n = {};
          const sp = special.slice();
          while (load.length < nSpec && sp.length) {
            const p = pickAt(sp);
            if (load.some((q) => q.imp === p.imp && q.imp !== "AVI")) continue;
            load.push(p);
          }
          for (let guard = 0; load.length < L.n && guard < 300; guard++) {
            const p = dg[Math.floor(rnd() * dg.length) % dg.length];
            if ((n[p.imp] || 0) >= 2) continue;
            n[p.imp] = (n[p.imp] || 0) + 1;
            load.push(p);
          }
          if (load.length < L.n) continue;
          const cb = cao.slice(),
            off = [];
          while (off.length < L.cao && cb.length) off.push(pickAt(cb));
          const cc = api.clashCount(load);
          if (cc < L.minClashes) continue;
          const cap = Math.floor(api.arrangementsOf(load) * L.maxRatio);
          const sols = countSolutions(load, cap + 1);
          if (sols < 1) continue;
          if (sols > cap) {
            if (!loose) loose = { load, off, solutions: sols };
            continue;
          }
          best = { load, off, solutions: sols };
        }
        if (!best) best = loose;
        if (!best) {
          // احتياط ثابت: شحنات متعارضة بوضوح وقابلة للحل
          const by = (list, imp, spx) => list.find((p) => p.imp === imp && (spx ? p.sp === spx : true));
          const load = [by(allowed, "RFL"), by(allowed, "ROX"), by(special, "AVI", "dog"), by(special, "EAT"), by(special, "HUM"), by(special, "RRY")];
          best = { load, off: [], solutions: countSolutions(load) };
          if (L.cao) best.off = [cao[0]];
        }
        const all = best.load
          .map((p) => Object.assign({}, p, { cao: false }))
          .concat(best.off.map((p) => Object.assign({}, p, { cao: true })));
        for (let i = all.length - 1; i > 0; i--) {
          const j = Math.floor(rnd() * (i + 1)) % (i + 1);
          [all[i], all[j]] = [all[j], all[i]];
        }
        all.forEach((p, i) => (p.id = "P" + i));
        return { pieces: all, solutions: best.solutions, level: level || 3 };
      },
      // مقفل بقرار المستخدم (29 نوفمبر 2026) لحين اعتماد جدول فرز نهائي — القواعد الحالية تطابق
      // الجدول 9.3.A (الطبعة 67) وكل منطق اللغز جاهز؛ لإعادة فتحه: locked: false
      locked: false,
      hintCost: 50,
      maxHints: 3,
      solveCost: 100,
      // يجد خطة صحيحة: board (9 ids أو null) مع إبقاء الشحنات المثبّتة في keep {id: خانة} إن أمكن.
      solve(pieces, keep) {
        const load = pieces.filter((p) => !p.cao);
        const fixed = keep || {};
        const board = new Array(CELLS).fill(null),
          used = new Set();
        for (const p of load) {
          const at = fixed[p.id];
          if (typeof at !== "number" || board[at]) continue;
          board[at] = p;
          used.add(p.id);
        }
        const free = load.filter((p) => !used.has(p.id));
        const ok = (i, p) => neighbors(i).every((j) => !board[j] || !clash(board[j], p));
        for (let i = 0; i < CELLS; i++)
          for (const j of neighbors(i)) if (board[i] && board[j] && clash(board[i], board[j])) return null;
        const go = (k) => {
          if (k === free.length) return true;
          const p = free[k];
          for (let i = 0; i < CELLS; i++) {
            if (board[i] || !ok(i, p)) continue;
            board[i] = p;
            if (go(k + 1)) return true;
            board[i] = null;
          }
          return false;
        };
        return go(0) ? board.map((p) => (p ? p.id : null)) : null;
      },
      // تلميح واحد للخطة الحالية: أول خطأ مع سببه، وإلا وضع شحنة واحدة في مكانها من حل صحيح.
      // يعيد {kind, id, to, why, other}: to رقم خانة أو "off" أو "tray".
      hint(pieces, board, offload) {
        const byId = new Map(pieces.map((p) => [p.id, p]));
        const off = new Set(offload || []);
        const cell = {};
        (board || []).forEach((id, i) => id && (cell[id] = i));
        for (const p of pieces) if (p.cao && typeof cell[p.id] === "number") return { kind: "cao-loaded", id: p.id, to: "off" };
        for (const p of pieces) if (!p.cao && off.has(p.id)) return { kind: "wrong-off", id: p.id, to: "tray" };
        for (let i = 0; i < CELLS; i++) {
          const a = byId.get(board[i]);
          if (!a) continue;
          for (const j of neighbors(i)) {
            if (j < i) continue;
            const b = byId.get(board[j]);
            const why = clash(a, b);
            if (why) return { kind: "clash", id: b.id, other: a.id, why, to: "tray" };
          }
        }
        for (const p of pieces) if (p.cao && !off.has(p.id)) return { kind: "cao-left", id: p.id, to: "off" };
        const sol = api.solve(pieces, cell) || api.solve(pieces);
        if (!sol) return null;
        for (let i = 0; i < CELLS; i++) {
          const id = sol[i];
          if (id && cell[id] !== i) return { kind: "place", id, to: i, other: board[i] || null };
        }
        return null;
      },
      // board: مصفوفة 9 عناصر (id أو null)، offload: مجموعة/مصفوفة ids المنزّلة
      check(pieces, board, offload) {
        const byId = new Map(pieces.map((p) => [p.id, p]));
        const off = new Set(offload || []);
        const onBoard = new Set((board || []).filter(Boolean));
        const pairs = [];
        for (let i = 0; i < CELLS; i++) {
          const a = byId.get(board[i]);
          if (!a) continue;
          for (const j of neighbors(i)) {
            if (j < i) continue;
            const b = byId.get(board[j]);
            const why = clash(a, b);
            if (why) pairs.push({ a: i, b: j, why });
          }
        }
        const caoLoaded = [],
          wrongOff = [],
          missing = [];
        for (const p of pieces) {
          if (p.cao && onBoard.has(p.id)) caoLoaded.push(p.id);
          if (!p.cao && off.has(p.id)) wrongOff.push(p.id);
          if (!p.cao && !onBoard.has(p.id) && !off.has(p.id)) missing.push(p.id);
        }
        const caoLeft = pieces.filter((p) => p.cao && !off.has(p.id) && !onBoard.has(p.id)).map((p) => p.id);
        const ok = !pairs.length && !caoLoaded.length && !wrongOff.length && !missing.length && !caoLeft.length;
        return { ok, pairs, caoLoaded, wrongOff, missing, caoLeft };
      },
    };
    return api;
  })();
  rules.uld = uld;

  // ===== تقييم نهاية الوردية =====
  const scoreboard = {
    accuracy(sorted, processed) {
      return processed > 0 ? Math.round((sorted / processed) * 100) : 0;
    },
    // التقدير مربوط بالمراحل: B = بلوغ المرحلة ٣ · A = بلوغ المرحلة ٤ بدقة 80% · S = التميّز داخلها
    sAt: 1000,
    grade(score, accuracy) {
      if (score >= scoreboard.sAt && accuracy >= 90) return "s";
      if (score >= STAGE_AT[4] && accuracy >= 80) return "a";
      if (score >= STAGE_AT[3]) return "b";
      return "c";
    },
    stars(grade) {
      return { s: 5, a: 4, b: 3, c: 2 }[grade];
    },
    hubStars(stars) {
      return Math.max(1, Math.min(3, Math.round((stars * 3) / 5)));
    },
  };
  rules.scoreboard = scoreboard;

  // غرفة التجميد: لغز انزلاقي 3×3 يفتح باب الغرفة قبل إدخال الطرد المجمّد.
  // الصفوف (من الأعلى) نطاقات الحرارة: COL 2–8°C · CRT 15–25°C · FRZ 0°C وما دونها.
  // القطع: 3 COL + 3 CRT + 2 FRZ وخانة فارغة. يُحل اللغز حين تقع كل قطعة في صف نطاقها.
  // الخلط يبدأ من الوضع المحلول بحركات قانونية فقط، فكل لوحة قابلة للحل دائماً.
  const freezer = (() => {
    const ROWS = ["COL", "CRT", "FRZ"];
    const BANDS = ["2–8°C", "15–25°C", "0°C"];
    const SOLVED = ["COL", "COL", "COL", "CRT", "CRT", "CRT", "FRZ", "FRZ", null];
    const neighbors = (i) => {
      const r = Math.floor(i / 3);
      const c = i % 3;
      const out = [];
      if (r > 0) out.push(i - 3);
      if (r < 2) out.push(i + 3);
      if (c > 0) out.push(i - 1);
      if (c < 2) out.push(i + 1);
      return out;
    };
    const isSolved = (board) =>
      Array.isArray(board) &&
      board.length === 9 &&
      board.filter((t) => t === null).length === 1 &&
      board.every((t, i) => t === null || ROWS[Math.floor(i / 3)] === t) &&
      ["COL", "CRT", "FRZ"].every((k) => board.filter((t) => t === k).length === SOLVED.filter((t) => t === k).length);
    const move = (board, i) => {
      if (!Array.isArray(board) || i < 0 || i > 8 || board[i] === null) return null;
      const blank = board.indexOf(null);
      if (!neighbors(i).includes(blank)) return null;
      const next = board.slice();
      next[blank] = next[i];
      next[i] = null;
      return next;
    };
    const shuffle = (rng, moves) => {
      const rnd = typeof rng === "function" ? rng : Math.random;
      let board = SOLVED.slice();
      let prev = -1;
      for (let n = 0; n < (moves || 60); n++) {
        const blank = board.indexOf(null);
        const opts = neighbors(blank).filter((i) => i !== prev);
        const pick = opts[Math.floor(rnd() * opts.length) % opts.length];
        prev = blank;
        board = move(board, pick);
      }
      // لوحة محلولة أو قريبة جداً من الحل لا تُعطى للاعب
      return isSolved(board) ? shuffle(rnd, (moves || 60) + 7) : board;
    };
    return {
      ROWS,
      BANDS,
      SOLVED,
      neighbors,
      isSolved,
      move,
      shuffle,
      // ظهور الطرد المجمّد على الحزام: مرة واحدة في كل مرة، بعد أول طرود، وبنسبة محدودة.
      spawnChance: 0.11,
      minProcessed: 2,
      shouldSpawn(ctx) {
        if (!ctx || ctx.present) return false;
        if ((ctx.processed || 0) < freezer.minProcessed) return false;
        const rnd = typeof ctx.rng === "function" ? ctx.rng : Math.random;
        return rnd() < Math.min(1, freezer.spawnChance * (ctx.boost || 1));
      },
      reward: { score: 50, time: 8 },
      // فتح الباب بحل اللغز، وغرامة فوات الطرد المجمّد أو ترك الباب مقفلاً.
      unlockBonus: 30,
      penalty: 20,
      // مهلة حل اللغز؛ انتهاؤها دون حل يخصم timeoutPenalty ويُغلق اللغز (الطرد يبقى بجانب الباب لمحاولة أخرى)
      seconds: 45,
      timeoutPenalty: 25,
      // غرامة انتهاء المهلة: لا تتكرر مع غرامة ترك الباب مقفلاً لنفس الطرد
      timeoutLoss(score) {
        return Math.max(0, Math.min(+score || 0, freezer.timeoutPenalty));
      },
      // بعد إدخال الطرد يبقى الباب مفتوحاً ثوانيَ ثم يُقفل من جديد؛ ويبقى أطول إن حُلّ اللغز بلا طرد.
      closeAfterDelivery: 2.6,
      closeIdle: 18,
    };
  })();
  rules.freezer = freezer;

  // ===== انسداد الحزام + الطرد الثقيل + لغز بطاقات تشغيل الرافعة (كلها داخل المستودع) =====
  // الحزام يتوقف (يتجمد الوقت) حين تتراكم الصناديق عليه فوق الحد، ولا يعود حتى تُنقل الزائدة إلى مناطقها.
  const belt = {
    jamAt: 9,
    clearAt: 4,
    clearReward: 20,
    warnAt: 7,
    jammed(count) {
      return count >= belt.jamAt;
    },
    cleared(count) {
      return count <= belt.clearAt;
    },
  };
  rules.belt = belt;

  // طرد واحد ثقيل لا يُرفع باليد؛ تنقله الرافعة إلى منطقته الصحيحة (+50)
  const heavy = {
    kg: 850,
    deliverReward: 50,
    solveReward: 100,
    failPenalty: 50,
    window: [30, 75],
    canLiftByHand(item) {
      return !(item && item.isHeavy);
    },
  };
  rules.heavy = heavy;

  // لغز البطاقات: 9 بطاقات = 4 ملصقات مواد خطرة + 4 أكواد مطابقة + بطاقة شرارة (ألعاب نارية).
  // يُقلب ملصق مع كوده فيتطابقان. المهلة 60 ثانية.
  const cards = {
    seconds: 60,
    pairs: 4,
    size: 9,
    wildTimeBonus: 10,
    // إغلاق اللغز قبل حلّه = استسلام: يُخصم quitPenalty (الطرد الثقيل يبقى، وانتهاء الوقت له غرامته الأكبر)
    quitPenalty: 20,
    build(pool, rng) {
      const rnd = typeof rng === "function" ? rng : Math.random;
      const seen = new Set();
      const uniq = (pool || []).filter((e) => e && !seen.has(e.key) && seen.add(e.key));
      const picked = [];
      const bag = uniq.slice();
      while (picked.length < cards.pairs && bag.length) picked.push(bag.splice(Math.floor(rnd() * bag.length), 1)[0]);
      const deck = [];
      picked.forEach((e, i) => {
        deck.push({ id: "L" + i, key: e.key, kind: "label", data: e });
        deck.push({ id: "C" + i, key: e.key, kind: "code", data: e });
      });
      deck.push({ id: "W", key: "wild", kind: "wild", data: null });
      for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
      }
      return deck;
    },
    isPair(a, b) {
      return !!a && !!b && a.id !== b.id && a.kind !== "wild" && b.kind !== "wild" && a.key === b.key && a.kind !== b.kind;
    },
    won(deck, matched) {
      return deck.filter((c) => c.kind !== "wild").every((c) => matched.has(c.id));
    },
  };
  rules.cards = cards;

  // كومبو الرقصة: فرزات صحيحة متتالية والمفتش يتحرك بلا توقف بينها.
  // الوقوف أكثر من maxIdle ثانية أو مرور maxGap ثانية بلا فرز أو خطأ فرز ⇒ تنكسر الرقصة.
  // عند الفرزة الثالثة وكل فرزة بعدها: "Ballet xN!" ومكافأة تكبر حتى سقف.
  const ballet = {
    minChain: 3,
    maxIdle: 1.2,
    maxGap: 8,
    bonusStep: 20,
    bonusCap: 100,
    spinSeconds: 0.75,
    initial() {
      return { count: 0, idle: 0, gap: 0 };
    },
    bonus(count) {
      return count >= ballet.minChain ? Math.min(ballet.bonusCap, (count - ballet.minChain + 1) * ballet.bonusStep) : 0;
    },
    // يُستدعى كل إطار؛ يعيد حالة جديدة (count=0 إن انكسرت الرقصة)
    tick(state, dt, moving) {
      if (!state.count) return ballet.initial();
      const idle = moving ? 0 : state.idle + dt;
      const gap = state.gap + dt;
      if (idle > ballet.maxIdle || gap > ballet.maxGap) return ballet.initial();
      return { count: state.count, idle, gap };
    },
    // فرزة صحيحة: تزيد العدّاد وتعيد مكافأة الرقصة إن بلغت الحد الأدنى
    onSort(state) {
      const count = state.count + 1;
      const bonus = ballet.bonus(count);
      return { state: { count, idle: 0, gap: 0 }, triggered: bonus > 0, count, bonus };
    },
    onMiss() {
      return ballet.initial();
    },
  };
  rules.ballet = ballet;

  // ===== تقرير أخطاء الوردية: سبب قصير لكل خطأ، مجمّعة ومرتبة بالنقاط المفقودة =====
  // السجل: [{ k, a?, b?, pts, txt? }] — k نوع الخطأ، a الطرد، b الطرد المتعارض معه.
  const LESSON = {
    explosive: { ar: "المتفجرات (1) تُعزل عن معظم المواد الخطرة.", en: "Explosives (1) are segregated from most dangerous goods." },
    s14: { ar: "1.4S لا تُعزل إلا عن متفجرات أخرى.", en: "1.4S is only segregated from other explosives." },
    oxidizer: { ar: "المؤكسد 5.1 يزيد اشتعال المواد القابلة للاشتعال.", en: "Oxidizer 5.1 feeds the fire of flammables." },
    corrosive: { ar: "الأكّالة 8 تتفاعل معها وقد تُتلف العبوة.", en: "Corrosives (8) react with it and can breach the package." },
    lithium: { ar: "بطاريات الليثيوم RLI قد تسخن وتُشعل ما حولها.", en: "Lithium batteries (RLI) can overheat and ignite nearby cargo." },
    table: { ar: "زوج ممنوع في جدول IATA 9.3.A.", en: "A forbidden pair in IATA Table 9.3.A." },
    "hz-general": { ar: "المادة الخطرة مكانها قفص DGR فقط.", en: "Dangerous goods go in a DGR cage only." },
    "hz-only": { ar: "أقفاص DGR للمواد الخطرة فقط.", en: "DGR cages are for dangerous goods only." },
    zone: { ar: "طابِق رمز الملصق مع لافتة المنطقة.", en: "Match the label code to the zone sign." },
    cao: { ar: "CAO = طائرة شحن فقط؛ ارفضه على رحلة ركاب.", en: "CAO = cargo aircraft only; refuse it on a passenger flight." },
    quiz: { ar: "الإجابة الصحيحة: ", en: "Correct answer: " },
    chill: { ar: "افرز طرود ❄️ قبل نفاد مؤقتها.", en: "Sort ❄️ parcels before their timer runs out." },
    missed: { ar: "لا تترك الطرود تسقط من نهاية الحزام.", en: "Don't let parcels fall off the belt's end." },
    "missed-hz": { ar: "المادة الخطرة الفائتة خطر على السلامة — أولويتها أعلى.", en: "A missed dangerous good is a safety risk — sort it first." },
    fine: { ar: "لا تترك الطرد خارج منطقته؛ المفتش يغرّمك.", en: "Never leave a parcel outside its zone; the inspector fines it." },
    hazard: { ar: "راقب المستودع: المس مخالفة السلامة قبل أن ينتهي وقتها.", en: "Watch the warehouse: tap a safety violation before its time runs out." },
    "hazard-insp": { ar: "بلّغ عن مخالفات السلامة قبل أن يمر المفتش بها.", en: "Report safety violations before the inspector walks past them." },
    smallfire: { ar: "حريق صغير؟ خذ أقرب طفاية فوراً ووجّهها لقاعدة اللهب.", en: "Small fire? Grab the nearest extinguisher at once and aim at the base of the flames." },
  };
  const oxidizerPairs = new Set(["3+5.1", "4.1+5.1", "4.2+5.1"]);
  const corrosivePairs = new Set(["3+8", "4.3+8", "5.1+8"]);
  const debrief = {
    LESSON,
    maxRows: 3,
    // سبب تعارض زوج من المواد الخطرة (مفتاح في LESSON)
    why(a, b) {
      const da = (a && a.div) || "",
        db = (b && b.div) || "";
      if (is1_4S(da) || is1_4S(db)) return "s14";
      if (isExplosive(da) || isExplosive(db)) return "explosive";
      if ((da === "9" && isLithium(a)) || (db === "9" && isLithium(b))) return "lithium";
      const key = da < db ? da + "+" + db : db + "+" + da;
      if (oxidizerPairs.has(key)) return "oxidizer";
      if (corrosivePairs.has(key)) return "corrosive";
      return "table";
    },
    // مفتاح التجميع: نفس الخطأ يتكرر ⇒ سطر واحد مع العدد
    key(e) {
      if (!e) return "";
      if (e.k === "iata") {
        const p = [e.a && e.a.imp, e.b && e.b.imp].sort();
        return "iata:" + p.join("+");
      }
      if (e.k === "hz-general") return "hz-general:" + (e.a && e.a.imp);
      if (e.k === "zone") return "zone:" + (e.a && e.a.t) + ">" + (e.zone || "");
      if (e.k === "quiz") return "quiz:" + (e.txt || "");
      if (e.k === "missed") return e.a && e.a.isHz ? "missed-hz" : "missed";
      return e.k;
    },
    lesson(e) {
      if (!e) return "table";
      if (e.k === "iata") return debrief.why(e.a, e.b);
      if (e.k === "missed") return e.a && e.a.isHz ? "missed-hz" : "missed";
      return LESSON[e.k] ? e.k : "table";
    },
    // يعيد { rows: أهم maxRows أخطاء, more: عدد الأنواع الباقية, total, lost }
    summarize(log, maxRows) {
      const lim = maxRows || debrief.maxRows;
      const groups = new Map();
      let total = 0,
        lost = 0;
      for (const e of log || []) {
        if (!e || !e.k) continue;
        total++;
        lost += Math.max(0, +e.pts || 0);
        const k = debrief.key(e);
        const g = groups.get(k);
        if (g) {
          g.n++;
          g.pts += Math.max(0, +e.pts || 0);
        } else groups.set(k, { key: k, k: e.k, n: 1, pts: Math.max(0, +e.pts || 0), lesson: debrief.lesson(e), first: e });
      }
      // الأهم أولاً: النقاط المفقودة ثم التكرار، والخطر قبل غيره عند التعادل
      const sev = (g) => (g.k === "iata" || g.k === "cao" || g.lesson === "missed-hz" || g.k === "hz-general" ? 1 : 0);
      const all = [...groups.values()].sort((x, y) => y.pts - x.pts || y.n - x.n || sev(y) - sev(x));
      return { rows: all.slice(0, lim), more: Math.max(0, all.length - lim), total, lost };
    },
  };
  rules.debrief = debrief;

  // ===== موسيقى الإيقاع: تتسارع وتكثف طبقاتها مع الكومبو والحمى =====
  // layers: 0 إيقاع وباص · 1 + صنج · 2 + لحن · 3 + طبل ثانٍ وصنج سريع
  const music = {
    bpm: [104, 104, 112, 120, 124, 128],
    feverBpm: 136,
    level(combo, fever) {
      const c = Math.max(1, Math.min(COMBO_MAX, Math.floor(+combo || 1)));
      if (fever) return { bpm: music.feverBpm, layers: 3, fever: true };
      const layers = c >= 5 ? 3 : c >= 3 ? 2 : c >= 2 ? 1 : 0;
      return { bpm: music.bpm[c], layers, fever: false };
    },
    stepSeconds(bpm) {
      return 60 / Math.max(40, +bpm || 104) / 4;
    },
  };
  rules.music = music;

  root.WarehouseRules = rules;
})(globalThis);
