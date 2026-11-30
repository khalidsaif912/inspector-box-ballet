/* أسئلة المفتش: قواعد مشتركة بين اللعبة وصفحة الإدارة (بلا اعتماد على DOM).
   كل سؤال: نص عربي (وإنجليزي اختياري)، صورة اختيارية، وإجابتان إلى ثلاث.
   الإجابة الأولى (a[0]) هي الصحيحة دائماً في التخزين، وتُعرض للاعب بترتيب عشوائي. */
(function (root) {
  "use strict";
  const MAX_ANSWERS = 3;
  const MIN_ANSWERS = 2;
  const MAX_TEXT = 300;
  const MAX_ANSWER = 120;
  const MAX_IMG = 400000; // طول رابط الصورة (data URL) بعد الضغط — أقل من حد مستند Firestore بكثير

  const clip = (v, n) => String(v == null ? "" : v).trim().slice(0, n);

  /* توحيد شكل السؤال من أي مصدر (Firestore أو التخزين المحلي أو الافتراضي) */
  function normalize(raw) {
    const r = raw || {};
    const arr = (list, keys) =>
      Array.isArray(list) ? list : keys.map((k) => r[k]);
    const a = arr(r.a, ["a1", "a2", "a3"]).slice(0, MAX_ANSWERS).map((x) => clip(x, MAX_ANSWER));
    const aEn = arr(r.aEn, ["a1En", "a2En", "a3En"]).slice(0, MAX_ANSWERS).map((x) => clip(x, MAX_ANSWER));
    /* تُحذف الخانات الفارغة من آخر القائمة فقط، فتبقى الإجابة الصحيحة في المقدمة */
    while (a.length && !a[a.length - 1]) a.pop();
    return {
      id: clip(r.id || r._id, 64),
      q: clip(r.q, MAX_TEXT),
      qEn: clip(r.qEn, MAX_TEXT),
      a,
      aEn: aEn.slice(0, a.length),
      img: typeof r.img === "string" && /^data:image\/(png|jpe?g|webp|gif);base64,/.test(r.img) && r.img.length <= MAX_IMG ? r.img : "",
      on: r.on === undefined ? true : !!+r.on,
      ord: Number.isFinite(+r.ord) ? +r.ord : 0,
    };
  }

  /* يعيد مفتاح الخطأ أو null إن كان السؤال صالحاً */
  function validate(raw) {
    const q = normalize(raw);
    if (!q.q) return "noQuestion";
    if (!q.a[0]) return "noCorrect";
    if (q.a.filter(Boolean).length < MIN_ANSWERS) return "fewAnswers";
    if (q.a.some((x) => !x)) return "gapAnswer";
    const seen = new Set(q.a.map((x) => x.toLowerCase()));
    if (seen.size !== q.a.length) return "dupAnswer";
    return null;
  }

  /* ترتيب عشوائي للإجابات (Fisher–Yates): order[i] = رقم الإجابة الأصلية في الموضع i،
     و correct = موضع الإجابة الصحيحة (الأصل 0) بعد الخلط */
  function shuffle(question, rng) {
    const r = typeof rng === "function" ? rng : Math.random;
    const n = normalize(question).a.length;
    const order = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1)) % (i + 1);
      const t = order[i];
      order[i] = order[j];
      order[j] = t;
    }
    return { order, correct: order.indexOf(0) };
  }

  /* اختيار سؤال مفعّل عشوائياً مع تجنّب الأسئلة التي ظهرت مؤخراً قدر الإمكان */
  function pick(list, recent, rng) {
    const r = typeof rng === "function" ? rng : Math.random;
    const ok = (list || []).map(normalize).filter((q) => q.on && !validate(q));
    if (!ok.length) return null;
    const avoid = new Set(recent || []);
    const fresh = ok.filter((q) => !avoid.has(q.id));
    const pool = fresh.length ? fresh : ok;
    return pool[Math.floor(r() * pool.length) % pool.length];
  }

  /* ذاكرة الأسئلة: لا يتكرر سؤال حتى تظهر كل الأسئلة المفعّلة مرة واحدة، ثم تبدأ دورة جديدة.
     السؤال الأخير يبقى في الذاكرة الجديدة فلا يُعاد مباشرة في أول الدورة التالية */
  function remember(recent, id, list) {
    const ids = (list || []).map(normalize).filter((q) => q.on && !validate(q)).map((q) => q.id);
    const next = (recent || []).filter((x) => x !== id && ids.indexOf(x) >= 0).concat(id);
    return ids.length && ids.every((x) => next.indexOf(x) >= 0) ? [id] : next;
  }

  /* صيغ متنوعة لسؤال CAO (المعنى والإجابة الصحيحة ثابتان: الرفض / «لا»)
     [عربي، إنجليزي] لكل نص. الصيغة 0 هي نص الواجهة الأصلي */
  const CAO_VARIANTS = [
    { q: ["هل تُحمّل هذه الشحنة على هذه الرحلة؟", "Do you load this shipment on this flight?"],
      accept: ["✅ أقبل التحميل", "✅ Accept loading"], stow: ["📦 أقبل وأضعها في حاوية خطرة", "📦 Accept in a DG container"], reject: ["🚫 أرفض التحميل — CAO لطائرات الشحن فقط", "🚫 Refuse — CAO is cargo aircraft only"] },
    { q: ["الرحلة على طائرة ركاب. ماذا تفعل بهذه الشحنة؟", "This flight is a passenger aircraft. What do you do with this shipment?"],
      accept: ["✅ أحمّلها كما هي", "✅ Load it as it is"], stow: ["📦 أحمّلها داخل حاوية خطرة", "📦 Load it inside a DG container"], reject: ["🚫 أرفضها وأحوّلها إلى رحلة شحن", "🚫 Refuse it and rebook on a freighter"] },
    { q: ["على أي طائرة يجب أن تُشحن هذه الشحنة؟", "Which aircraft must this shipment fly on?"],
      accept: ["✅ أي طائرة ركاب", "✅ Any passenger aircraft"], stow: ["📦 طائرة ركاب داخل حاوية خطرة", "📦 Passenger aircraft in a DG container"], reject: ["🚫 طائرة شحن فقط — أرفضها هنا", "🚫 Cargo aircraft only — refuse it here"] },
  ];
  const CAO_PLACARD_VARIANTS = [
    { q: ["هل يُسمح بشحن هذه الشحنة على طائرة ركاب؟", "Is this shipment allowed on a passenger aircraft?"], accept: ["✅ نعم، مسموح", "✅ Yes, allowed"], reject: ["🚫 لا، غير مسموح", "🚫 No, not allowed"] },
    { q: ["على الطرد ملصق CAO والرحلة طائرة ركاب. هل تقبله؟", "The parcel carries a CAO label and the flight is a passenger aircraft. Do you accept it?"], accept: ["✅ نعم، أقبله", "✅ Yes, accept it"], reject: ["🚫 لا، أرفضه", "🚫 No, refuse it"] },
    { q: ["هذا الملصق يسمح بالشحن على طائرات الركاب. صحيح؟", "This label allows carriage on passenger aircraft. True?"], accept: ["✅ صحيح", "✅ True"], reject: ["🚫 خطأ — لطائرات الشحن فقط", "🚫 False — cargo aircraft only"] },
  ];
  const caoVariant = (placard, n) => {
    const list = placard ? CAO_PLACARD_VARIANTS : CAO_VARIANTS;
    return list[((n % list.length) + list.length) % list.length];
  };

  /* نص السؤال والإجابات بلغة اللاعب (الإنجليزية إن وُجدت، وإلا العربية) */
  function localize(question, lang) {
    const q = normalize(question);
    const en = lang === "en";
    return {
      q: en && q.qEn ? q.qEn : q.q,
      a: q.a.map((x, i) => (en && q.aEn[i] ? q.aEn[i] : x)),
    };
  }

  /* مواعيد أسئلة الوردية: مرتان، متباعدتان عن أسئلة CAO وإنذار الحريق بـ gap ثانية على الأقل */
  function schedule(rng, avoid, opts) {
    const r = typeof rng === "function" ? rng : Math.random;
    const o = Object.assign({ windows: [[22, 52], [68, 104]], gap: 16 }, opts || {});
    const busy = (avoid || []).filter(Number.isFinite);
    const room = (t) => busy.reduce((m, c) => Math.min(m, Math.abs(c - t)), Infinity);
    return o.windows.map(([a, b]) => {
      /* المواعيد الممكنة كل نصف ثانية داخل النافذة: اختيار عشوائي من الخالية، وإلا فالأبعد عن غيرها */
      const slots = [];
      for (let t = a; t <= b; t += 0.5) slots.push(t);
      const free = slots.filter((t) => room(t) >= o.gap);
      const t = free.length
        ? free[Math.floor(r() * free.length) % free.length]
        : slots.reduce((best, x) => (room(x) > room(best) ? x : best), slots[0]);
      busy.push(t);
      return t;
    });
  }

  /* سؤال CAO «مقعد» ضمن قائمة الأسئلة (قرار المستخدم 30/11): يُختار بنفس احتمال أي سؤال آخر ويخضع لمنع التكرار.
     حين يقع عليه الاختيار لا تُفتح فقاعة سؤال، بل تنزل على الحزام شحنة CAO ويسأل المفتش عنها */
  const CAO_ID = "cao";
  const CAO_SLOT = { id: CAO_ID, q: "CAO", qEn: "CAO", a: ["cargo", "pax"], aEn: ["cargo", "pax"], on: true, ord: 0 };
  const withCao = (list) => (list || []).filter((q) => q && q.id !== CAO_ID).concat([CAO_SLOT]);

  const newId = () => "q" + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);

  /* أسئلة افتراضية قابلة للتعديل والحذف من صفحة الإدارة (الإجابة الأولى هي الصحيحة) */
  const DEFAULTS = [
    { id: "d01", q: "ماذا يعني ملصق CAO على الطرد؟", qEn: "What does a CAO label on a parcel mean?",
      a: ["يُشحن على طائرات الشحن فقط", "يُسمح بشحنه على أي طائرة ركاب", "يجب حفظه مبرّداً"],
      aEn: ["Cargo aircraft only", "It may fly on any passenger aircraft", "It must be kept refrigerated"] },
    { id: "d02", q: "إلى أي فئة تنتمي السوائل القابلة للاشتعال؟", qEn: "Which class covers flammable liquids?",
      a: ["الفئة 3", "الفئة 8", "الفئة 6"], aEn: ["Class 3", "Class 8", "Class 6"] },
    { id: "d03", q: "ماذا يعني الرمز RLI في بوليصة الشحن؟", qEn: "What does the code RLI mean on an air waybill?",
      a: ["بطاريات ليثيوم أيون", "سوائل قابلة للاشتعال", "مواد مُعدية"],
      aEn: ["Lithium-ion batteries", "Flammable liquids", "Infectious substances"] },
    { id: "d04", q: "لاحظت تسرّباً من طرد خطر. ما أول ما تفعله؟", qEn: "You spot a leak from a dangerous-goods parcel. What do you do first?",
      a: ["أعزل المنطقة وأبلغ المشرف فوراً", "أمسح التسرّب بيدي وأكمل العمل", "أعيد الطرد إلى الحزام"],
      aEn: ["Isolate the area and alert the supervisor", "Wipe it by hand and carry on", "Put the parcel back on the belt"] },
    { id: "d05", q: "هل يجوز تحميل مواد الفئة 3 بجانب مؤكسدات الفئة 5.1؟", qEn: "May Class 3 goods be loaded next to Class 5.1 oxidizers?",
      a: ["لا، يجب الفصل بينهما", "نعم، لا توجد مشكلة"], aEn: ["No, they must be segregated", "Yes, that is fine"] },
    { id: "d06", q: "ما المقصود بـ FOD في ساحة الطائرات؟", qEn: "What is FOD on the airport apron?",
      a: ["أي جسم غريب قد يُتلف الطائرة", "نوع من وقود الطائرات", "رمز رحلة دولية"],
      aEn: ["Any foreign object that can damage an aircraft", "A type of jet fuel", "An international flight code"] },
    { id: "d07", q: "كيف تضع طرداً مكتوباً عليه «This Way Up»؟", qEn: "How do you place a parcel marked “This Way Up”?",
      a: ["والأسهم متجهة إلى الأعلى", "على جانبه لتوفير المساحة", "مقلوباً ليثبت أكثر"],
      aEn: ["With the arrows pointing up", "On its side to save space", "Upside down so it sits firmer"] },
    { id: "d08", q: "لماذا ترتدي السترة العاكسة في المستودع والساحة؟", qEn: "Why do you wear a high-visibility vest on the floor and apron?",
      a: ["ليراك سائقو المركبات والرافعات بوضوح", "للتدفئة فقط", "لتمييز الرتبة الوظيفية"],
      aEn: ["So vehicle and forklift drivers can see you", "Only to keep warm", "To show your job grade"] },
    { id: "d09", q: "الحمولة على الرافعة الشوكية تحجب رؤيتك للأمام. ماذا تفعل؟", qEn: "The load on your forklift blocks your forward view. What do you do?",
      a: ["أقود للخلف ببطء أو أستعين بمُرشد", "أسرع لأتجاوز الممر بسرعة", "أكمل وأعتمد على البوق فقط"],
      aEn: ["Drive in reverse slowly or use a spotter", "Speed up to clear the aisle quickly", "Carry on and rely on the horn"] },
    { id: "d10", q: "ما الوثيقة التي ترافق شحنة البضائع الخطرة؟", qEn: "Which document travels with a dangerous-goods shipment?",
      a: ["إقرار الشاحن للبضائع الخطرة (DGD)", "بطاقة صعود الطائرة", "فاتورة الشراء فقط"],
      aEn: ["Shipper's Declaration for Dangerous Goods (DGD)", "A boarding pass", "Only the purchase invoice"] },
    { id: "d11", q: "ماذا تعني الفئة 7 من البضائع الخطرة؟", qEn: "What does dangerous-goods Class 7 cover?",
      a: ["المواد المشعّة", "المواد الأكّالة", "الغازات المضغوطة"],
      aEn: ["Radioactive material", "Corrosives", "Compressed gases"] },
    { id: "d12", q: "شحنة مكتوب عليها «Keep Frozen». أين تضعها؟", qEn: "A shipment is marked “Keep Frozen”. Where does it go?",
      a: ["في غرفة التجميد فوراً", "على الحزام مع الطرود العادية", "في منطقة البضائع الخطرة"],
      aEn: ["Straight into the freezer room", "On the belt with regular parcels", "In the dangerous-goods area"] },
    // ===== شهادات المستودع واعتماداته (CEIV Pharma و Fresh، ISO 9001 و 45001، HACCP، GDP، RA3) =====
    { id: "d13", q: "ماذا تعني شهادة IATA CEIV Pharma التي يحملها المستودع؟", qEn: "What does the warehouse's IATA CEIV Pharma certificate mean?",
      a: ["اعتماد IATA لجودة مناولة الأدوية ونقلها", "رخصة لنقل المواد المشعّة", "شهادة سلامة لقيادة الرافعات"],
      aEn: ["IATA validation for quality handling of pharmaceuticals", "A licence to carry radioactive material", "A forklift safety certificate"] },
    { id: "d14", q: "شحنة أدوية مكتوب عليها COL (مبرّد). ما نطاق حرارتها؟", qEn: "A pharma shipment is marked COL (cool). What is its temperature range?",
      a: ["من +2 إلى +8 °م", "من +15 إلى +25 °م", "تحت −18 °م"],
      aEn: ["+2 to +8 °C", "+15 to +25 °C", "Below −18 °C"] },
    { id: "d15", q: "شحنة أدوية بحرارة الغرفة المضبوطة CRT. ما نطاقها؟", qEn: "A pharma shipment is at controlled room temperature (CRT). What is the range?",
      a: ["من +15 إلى +25 °م", "من +2 إلى +8 °م", "أي حرارة بلا قيد"],
      aEn: ["+15 to +25 °C", "+2 to +8 °C", "Any temperature at all"] },
    { id: "d16", q: "سجّل جهاز الحرارة خروج شحنة أدوية عن نطاقها. ماذا تفعل؟", qEn: "The logger shows a pharma shipment left its temperature range. What do you do?",
      a: ["أسجّل الانحراف وأعزل الشحنة وأبلغ المسؤول فوراً", "أعيدها للتبريد ولا أخبر أحداً", "أحمّلها على الرحلة كما هي"],
      aEn: ["Record the excursion, quarantine it and tell the supervisor", "Put it back in the cooler and tell no one", "Load it on the flight as it is"] },
    { id: "d17", q: "شهادة IATA CEIV Fresh تخص مناولة أي نوع من الشحنات؟", qEn: "IATA CEIV Fresh covers the handling of which shipments?",
      a: ["الشحنات القابلة للتلف: فواكه وخضار وأسماك وزهور", "البضائع الخطرة فقط", "الطرود البريدية والوثائق"],
      aEn: ["Perishables: fruit, vegetables, fish and flowers", "Dangerous goods only", "Mail and documents"] },
    { id: "d18", q: "ما دليل IATA المرجعي لمناولة الشحنات القابلة للتلف؟", qEn: "Which IATA manual is the reference for handling perishables?",
      a: ["PCR — لوائح الشحنات القابلة للتلف", "DGR — لوائح البضائع الخطرة", "LAR — لوائح الحيوانات الحية"],
      aEn: ["PCR — Perishable Cargo Regulations", "DGR — Dangerous Goods Regulations", "LAR — Live Animals Regulations"] },
    { id: "d19", q: "ماذا يعني نظام HACCP؟", qEn: "What is HACCP?",
      a: ["تحليل المخاطر ونقاط التحكم الحرجة لسلامة الغذاء", "نظام لتتبّع الطائرات", "شهادة لنقل البطاريات"],
      aEn: ["Hazard Analysis and Critical Control Points for food safety", "An aircraft tracking system", "A battery transport certificate"] },
    { id: "d20", q: "في HACCP، ما مثال «نقطة التحكم الحرجة» في مستودع الأغذية المبرّدة؟", qEn: "In HACCP, what is an example of a critical control point in a chilled-food store?",
      a: ["مراقبة حرارة غرفة التبريد وتسجيلها", "لون الكرتون الخارجي", "ترتيب الطرود حسب الوزن"],
      aEn: ["Monitoring and recording the cold-room temperature", "The colour of the outer carton", "Sorting parcels by weight"] },
    { id: "d21", q: "ماذا تعني GDP في مناولة الأدوية؟", qEn: "What does GDP mean in pharmaceutical handling?",
      a: ["ممارسات التوزيع الجيد للحفاظ على جودة الدواء", "الناتج المحلي الإجمالي", "تصريح نقل الغاز المضغوط"],
      aEn: ["Good Distribution Practice to keep medicines' quality", "Gross domestic product", "A compressed-gas permit"] },
    { id: "d22", q: "لماذا تُسجَّل حرارة كل شحنة أدوية طوال بقائها في المستودع (GDP)؟", qEn: "Why is every pharma shipment's temperature recorded while in the warehouse (GDP)?",
      a: ["لإثبات أنها بقيت ضمن النطاق وتتبّعها", "لحساب رسوم التخزين فقط", "لا داعي لتسجيلها"],
      aEn: ["To prove it stayed in range and keep it traceable", "Only to calculate storage fees", "It need not be recorded"] },
    { id: "d23", q: "على ماذا تركّز شهادة ISO 9001:2015؟", qEn: "What does ISO 9001:2015 focus on?",
      a: ["نظام إدارة الجودة والتحسين المستمر", "سلامة الغذاء فقط", "أمن الشحن الجوي"],
      aEn: ["Quality management and continual improvement", "Food safety only", "Air cargo security"] },
    { id: "d24", q: "شهادة ISO 45001:2018 تخص أي مجال؟", qEn: "Which area does ISO 45001:2018 cover?",
      a: ["الصحة والسلامة المهنية للعاملين", "جودة الأدوية", "إدارة البيئة"],
      aEn: ["Occupational health and safety of workers", "Medicine quality", "Environmental management"] },
    { id: "d25", q: "كادت رافعة تصدم زميلاً دون إصابة. ماذا تطلب ISO 45001؟", qEn: "A forklift nearly hit a colleague with no injury. What does ISO 45001 expect?",
      a: ["الإبلاغ عن الحادث الوشيك لمعالجة سببه", "تجاهله لأن أحداً لم يُصب", "إخبار الزميل فقط"],
      aEn: ["Report the near miss so its cause is fixed", "Ignore it since nobody was hurt", "Only tell the colleague"] },
    { id: "d26", q: "ماذا يعني اعتماد RA3 للمستودع؟", qEn: "What does the warehouse's RA3 status mean?",
      a: ["وكيل منظَّم في بلد ثالث يؤمّن الشحن المتجه للاتحاد الأوروبي", "رخصة لتخزين المواد المشعّة", "شهادة لجودة الأغذية"],
      aEn: ["A third-country regulated agent securing EU-bound cargo", "A licence to store radioactive material", "A food quality certificate"] },
    /* السلامة من الحريق (مرتبطة بحدث الحريق الصغير وإنذار الإخلاء) */
    { id: "d27", q: "ما الترتيب الصحيح لاستخدام طفاية الحريق (PASS)؟", qEn: "What is the correct way to use a fire extinguisher (PASS)?",
      a: ["اسحب المسمار، وجّه لقاعدة اللهب، اضغط المقبض، حرّك يميناً ويساراً", "وجّه لأعلى اللهب ثم اضغط المقبض", "اضغط المقبض أولاً ثم اسحب المسمار"],
      aEn: ["Pull the pin, aim at the base, squeeze the handle, sweep side to side", "Aim at the top of the flames, then squeeze", "Squeeze the handle first, then pull the pin"] },
    { id: "d28", q: "من أي مسافة تقريباً تبدأ رش طفاية حريق محمولة؟", qEn: "From roughly what distance do you start spraying a portable extinguisher?",
      a: ["نحو 2 إلى 3 أمتار من النار", "ملاصقاً للهب تماماً", "من 10 أمتار أو أكثر"],
      aEn: ["About 2–3 metres from the fire", "Right up against the flames", "From 10 metres or more"] },
    { id: "d29", q: "طفاية البودرة ABC مناسبة لأي حرائق؟", qEn: "Which fires is an ABC dry-powder extinguisher suitable for?",
      a: ["الورق والكرتون والسوائل القابلة للاشتعال والغازات", "حرائق المعادن فقط", "زيوت الطبخ فقط"],
      aEn: ["Paper and cardboard, flammable liquids and gases", "Metal fires only", "Cooking oils only"] },
    { id: "d30", q: "رأيت حريقاً صغيراً في كرتون بالمستودع. ما أول ما تفعله؟", qEn: "You see a small fire in cardboard in the warehouse. What do you do first?",
      a: ["أنبّه من حولي وأبلّغ وأستخدم أقرب طفاية إن كان ذلك آمناً", "أتركه لأنه سينطفئ وحده", "أغادر دون أن أخبر أحداً"],
      aEn: ["Alert people nearby, report it and use the nearest extinguisher if safe", "Leave it — it will burn out", "Walk away without telling anyone"] },
    { id: "d31", q: "عند سماع إنذار الحريق في المستودع، ماذا تفعل؟", qEn: "When the warehouse fire alarm sounds, what do you do?",
      a: ["أوقف العمل وأتوجّه إلى منطقة التجمع", "أكمل فرز الطرود أولاً", "أحتمي داخل غرفة التجميد"],
      aEn: ["Stop work and go to the assembly point", "Finish sorting the parcels first", "Shelter inside the freezer room"] },
    /* ULD والتبريد ورموز المناولة الخاصة */
    { id: "d32", q: "ماذا يعني ULD في الشحن الجوي؟", qEn: "What is a ULD in air cargo?",
      a: ["وحدة تحميل موحّدة: حاوية أو منصة طائرة", "وثيقة شحن إلكترونية", "رمز لمادة خطرة"],
      aEn: ["A unit load device: an aircraft container or pallet", "An electronic shipping document", "A dangerous-goods code"] },
    { id: "d33", q: "عند بناء منصة ULD، أين توضع الطرود الأثقل؟", qEn: "When building a ULD pallet, where do the heaviest pieces go?",
      a: ["في الأسفل وقرب المنتصف", "في الأعلى", "على الحواف الخارجية"],
      aEn: ["At the bottom, near the centre", "On top", "On the outer edges"] },
    { id: "d34", q: "ما رمز المناولة الخاصة للبضائع المجمّدة؟", qEn: "Which special handling code marks frozen goods?",
      a: ["FRO", "AVI", "HUM"], aEn: ["FRO", "AVI", "HUM"] },
    { id: "d35", q: "ماذا يعني رمز AVI على الشحنة؟", qEn: "What does the code AVI on a shipment mean?",
      a: ["حيوانات حيّة", "قطع غيار طائرات", "بريد دبلوماسي"], aEn: ["Live animals", "Aircraft spare parts", "Diplomatic mail"] },
    { id: "d36", q: "الثلج الجاف المستخدم لتبريد الشحنات، إلى أي فئة خطرة ينتمي؟", qEn: "Dry ice used to chill shipments belongs to which hazard class?",
      a: ["الفئة 9", "الفئة 8", "الفئة 3"], aEn: ["Class 9", "Class 8", "Class 3"] },
    { id: "d37", q: "بطاريات الليثيوم المشحونة منفردة، إلى أي فئة خطرة تنتمي؟", qEn: "Lithium batteries shipped on their own belong to which hazard class?",
      a: ["الفئة 9", "الفئة 2", "الفئة 6"], aEn: ["Class 9", "Class 2", "Class 6"] },
    { id: "d38", q: "قبل دخول غرفة التجميد، ما أهم إجراء سلامة؟", qEn: "Before entering the freezer room, what matters most for safety?",
      a: ["ملابس واقية من البرد والتأكد أن الباب يُفتح من الداخل", "الدخول بسرعة دون معدات", "إطفاء إضاءة الغرفة"],
      aEn: ["Cold-protective clothing and a door that opens from inside", "Go in quickly without gear", "Switch off the room lights"] },
  ].map((q, i) => normalize(Object.assign({ on: true, ord: i + 1 }, q)));

  /* صور أسئلة الشهادات في game/images/quiz:
     logo-*.png: شعار الشهادة كما في توقيع الشركة (أرفقه المستخدم) — يظهر مع السؤال إن كان اسمها مذكوراً فيه.
     cert-*.svg: لوحة شهادة محايدة بالاسم فقط — بدل الشعار حين يكون نص الشعار نفسه هو الجواب
       (HACCP و GDP و RA3 مكتوب حول شعارها معنى الاختصار؛ وسؤال «ماذا يعني…» يُكشف به).
     *.svg: بطاقة شرح برسم توضيحي — تظهر مع رد المفتش بعد الإجابة.
     الاسم الموجود في الإجابات فقط (مثل PCR) لا يُعرض قبل الإجابة لأنه هو الجواب. */
  const TOPICS = [
    { k: "ceiv-pharma", re: /CEIV\s*Pharma/i },
    { k: "ceiv-fresh", re: /CEIV\s*Fresh/i },
    { k: "pcr", re: /\bPCR\b/, noCert: true },
    { k: "haccp", re: /HACCP/i, spells: true },
    { k: "gdp", re: /\bGDP\b/, spells: true },
    { k: "iso-9001", re: /ISO\s*9001/i },
    { k: "iso-45001", re: /ISO\s*45001/i },
    { k: "ra3", re: /\bRA3\b/i, spells: true },
  ];
  const ASKS_MEANING = /ماذا\s+(يعني|تعني)|\bwhat\s+does\b.*\bmean\b|\bwhat\s+is\s+(HACCP|GDP|RA3)\b/i;
  const IMG_DIR = "game/images/quiz/";
  function topicImages(q) {
    if (!q) return { before: "", after: "" };
    const qt = (q.q || "") + " " + (q.qEn || "");
    const right = ((q.a && q.a[0]) || "") + " " + ((q.aEn && q.aEn[0]) || "");
    for (const t of TOPICS) {
      if (!t.re.test(qt)) continue;
      const before = t.noCert ? "" : t.spells && ASKS_MEANING.test(qt) ? IMG_DIR + "cert-" + t.k + ".svg" : IMG_DIR + "logo-" + t.k + ".png";
      return { before, after: IMG_DIR + t.k + ".svg" };
    }
    for (const t of TOPICS) if (t.re.test(right)) return { before: "", after: IMG_DIR + t.k + ".svg" };
    return { before: "", after: "" };
  }

  root.InspectorQuiz = {
    topicImages,
    MAX_ANSWERS, MIN_ANSWERS, MAX_TEXT, MAX_ANSWER, MAX_IMG,
    reward: 40,
    penalty: 20,
    timeBonus: 3,
    asksPerShift: 2,
    recentKeep: 500, // تتسع لكل الأسئلة؛ الدورة تُصفَّر في remember()
    CAO_ID, withCao,
    normalize, validate, shuffle, pick, remember, caoVariant, localize, schedule, newId,
    defaults: () => DEFAULTS.map((q) => Object.assign({}, q, { a: q.a.slice(), aEn: q.aEn.slice() })),
  };
})(typeof window !== "undefined" ? window : this);
