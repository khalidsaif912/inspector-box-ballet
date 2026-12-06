/* Shared AR/EN layer for the game wrapper (index.html) and the game (game.html). */
(function (root) {
  'use strict';

  var LS_KEY = 'acg_lang';
  var AR = /[\u0600-\u06FF]/;

  var EN = {
    /* ---- wrapper ---- */
    'مستودع الشحن الجوي 3D': 'Air Cargo Warehouse 3D',
    'مستودع الشحن الجوي 3D — IATA DGR': 'Air Cargo Warehouse 3D — IATA DGR',
    'مستودع الشحن الجوي 3D - نظام المواد الخطرة IATA DGR HD': 'Air Cargo Warehouse 3D — IATA DGR HD',
    'لعبة ثلاثية الأبعاد لتدريب موظفي مستودعات الشحن الجوي: فرز المواد الخطرة وفصلها وفق IATA DGR، مناولة الطرود وتحميل الـULD، اكتشاف مخالفات السلامة، الحريق والطوارئ، وقيادة الرافعة الشوكية.':
      'A 3D training game for air cargo warehouse staff: sorting and segregating dangerous goods to IATA DGR, handling parcels and loading ULDs, spotting safety violations, fire and emergencies, and driving the forklift.',
    'لعبة مستودع الشحن الجوي': 'Air cargo warehouse game',
    'شعار اللعبة': 'Game logo',
    'فرز المواد الخطرة IATA DGR · تدريب تفاعلي': 'Dangerous goods sorting IATA DGR · interactive training',
    'تثبيت اللعبة': 'Install game',
    'التحكم': 'Controls',
    'ملء الشاشة': 'Fullscreen',
    'اللعبة تعمل داخل إطار — اضغط داخل الإطار لتفعيل لوحة المفاتيح': 'The game runs in a frame — click inside it to activate the keyboard',
    'للتثبيت على iPhone: زر المشاركة ← إضافة إلى الشاشة الرئيسية': 'To install on iPhone: Share button → Add to Home Screen',
    'إغلاق': 'Close',
    'تعليمات التحكم': 'Controls guide',
    'الحركة والتفاعل والفرز — على الكمبيوتر والهاتف.': 'Movement, interaction and sorting — on desktop and phone.',
    '💻 على الكمبيوتر': '💻 On desktop',
    '📱 على الهاتف': '📱 On phone',
    'الحركة': 'Movement',
    'الالتقاط والتفاعل': 'Pick up / interact',
    'إسقاط الطرد فوراً': 'Drop parcel instantly',
    'الجري': 'Sprint',
    'الاندفاع السريع': 'Dash',
    'إيقاف / متابعة': 'Pause / resume',
    'تفاعل سريع بالفأرة': 'Quick mouse interact',
    'اسحب في النصف الأيسر': 'Drag on the left half',
    '✋ زر الالتقاط': '✋ Pick up button',
    'وضع الطرد أو إسقاطه': 'Stow or drop parcel',
    '✋ مرة أخرى': '✋ Tap again',
    '⚡ زر الاندفاع': '⚡ Dash button',
    'الصوت والمؤثرات': 'Audio & effects',
    '🔊 أعلى الملعب': '🔊 Top of the field',

    /* ---- loading / start ---- */
    'مستودع الشحن الجوي': 'Air Cargo Warehouse',
    'مشاركة اللعبة': 'Share the game',
    '📤 مشاركة اللعبة': '📤 Share the game',
    'امسح الباركود بكاميرا الجوال، أو انسخ الرابط وأرسله': 'Scan the code with a phone camera, or copy the link and send it',
    'باركود رابط اللعبة': 'QR code of the game link',
    'رابط اللعبة': 'Game link',
    '📋 نسخ الرابط': '📋 Copy link',
    '📤 مشاركة': '📤 Share',
    '⬇️ حفظ الباركود': '⬇️ Save QR code',
    'جاري تجهيز مستودع الشحن الجوي وتصنيف الشحنات...': 'Preparing the air cargo warehouse and classifying shipments...',
    'تلميح: حافظ على فصل المواد الخطرة لتجنب الغرامات!': 'Tip: keep dangerous goods segregated to avoid fines!',
    'تلميح: المسافة أو E أو F للالتقاط والتفاعل.': 'Tip: Space, E or F to pick up and interact.',
    'تلميح: Shift للجري، و Q أو X لإسقاط الطرد فوراً.': 'Tip: Shift to sprint, Q or X to drop the parcel instantly.',
    'تلميح: الطرود المبرّدة لها مؤقت — أسرع قبل أن تفسد!': 'Tip: chilled parcels are on a timer — hurry before they spoil!',
    'التقط · افحص · افرز — قبل أن يفوت الحزام': 'Pick · Inspect · Sort — before the belt wins',
    'العب الآن': 'Play now',
    'الرقم الوظيفي': 'Employee ID',
    'سجّل دخولك بالرقم الوظيفي أو جرّب كضيف لتبدأ': 'Sign in with your employee ID or try as a guest to start',
    'جرّب بدون رقم وظيفي (لا تُسجَّل نتيجتك)': 'Try without an ID (your score is not saved)',
    'الدخول والشخصية': 'Sign-in and character',
    'النتائج والإعدادات': 'Results and settings',
    'النوافذ': 'Panels',
    'مثال: 82645': 'e.g. 82645',
    'دخول': 'Sign in',
    'تغيير': 'Change',
    'تسجيل الدخول': 'Sign in',
    'الرقم الوظيفي غير موجود': 'Employee ID not found',
    'المتصدرون عالمياً': 'Global leaders',
    'سيُفعَّل قريباً': 'Coming soon',
    'كن أول المتصدرين': 'Be the first leader',
    'تعذّر التحميل': 'Could not load',
    '🎮 الحركة [WASD أو الأسهم] • الالتقاط والتفاعل [E أو F أو مسافة] • الجري [Shift] • الإيقاف [Esc]': '🎮 Move [WASD / arrows] • Pick up [E / F / Space] • Sprint [Shift] • Pause [Esc]',
    'كن أول الأبطال': 'Be the first champion',
    'لوحة المتصدرين': 'Leaderboard',
    'العب لتسجّل أول نتيجة': 'Play to post the first score',
    'صوت المستودع': 'Warehouse ambience',
    'المؤثرات الصوتية': 'Sound effects',
    'الموسيقى': 'Music',
    'المؤثرات': 'Effects',
    'الرسائل التعليمة': 'Tips',
    'الوضع الليلي': 'Night mode',
    'شفافية الغلاف': 'Cover transparency',
    'جودة الرسوم': 'Graphics quality',
    'تلقائي': 'Auto',
    'التعليمات': 'Tips',
    'دليل سريع': 'Quick guide',
    'المهام': 'Missions',
    'مهام اليوم': "Today's missions",
    'الإسقاط السريع': 'Quick drop',
    'مسافة': 'Space',
    'الإيقاف': 'Pause',
    'دليل الفرز الكامل': 'Full sorting guide',
    'افحص ملصق كل طرد وضعه في منطقته الصحيحة قبل أن يفوته الحزام.': 'Check each parcel label and put it in the right zone before the belt carries it away.',
    'المتصدرون': 'Leaders',
    'الإعدادات': 'Settings',
    'قريباً': 'Coming soon',
    '🎯 مهام اليوم': "🎯 Today's missions",
    '🏆 الأرقام القياسية': '🏆 Records',
    '⚙️ الإعدادات': '⚙️ Settings',
    '🎓 المرحلة 1': '🎓 Stage 1',
    'مستودع الشحن': 'Air Cargo',
    'اندفاع': 'Dash',
    'تغيير اللغة / Change language': 'Change language / تغيير اللغة',
    'لون سترتك': 'Vest colour',
    'الشخصية': 'Character',
    'طاقم أرضي': 'Ground crew',
    'شخصية 3D': '3D character',
    'عامل المستودع': 'Warehouse worker',
    'تيمي المرح': 'Funny Timmy',
    'الروبوت': 'Robot',
    'فانغارد المدرّع': 'Vanguard',
    'رتبة مفتش مساعد': 'Assistant Inspector rank',
    'رتبة مشرف وردية': 'Shift Supervisor rank',
    'اختر شخصيتك': 'Choose your character',
    'ثم اضغط «العب الآن» داخل اللعبة': 'Then press “Play now” inside the game',
    'موصى بها': 'Recommended',
    'طرد مجمّد': 'Frozen parcel',
    'غرفة الشخصيات': 'Character room',
    'بناء المستودع': 'Building the warehouse',
    'الرافعة الشوكية': 'Forklift',
    'تعذّر': 'Failed',
    /* ---- بوابة الكمبيوتر: دعوة لفتح اللعبة على الهاتف ---- */
    'هذه الوردية تبدأ من جيبك': 'This shift starts in your pocket',
    'مستودع الشحن الجوي صُمّم لإبهامك قبل أي شيء: الرافعة تستجيب للمسة، والطرود تُرفع بطرفة إصبع، والمستودع كله يتّسع في راحة يدك. على الهاتف تميل الكاميرا مع جسدك، ويصبح الفرز إحساساً لا نقرات — وهذا ما لا تمنحه شاشة ثابتة وفأرة.':
      'Air Cargo Warehouse was built for your thumbs first: the forklift answers to a touch, parcels lift at a fingertip, and the whole warehouse fits in your palm. On a phone the camera leans with your body and sorting becomes a feel rather than a series of clicks — something a fixed screen and a mouse cannot give you.',
    'صوّب كاميرا هاتفك نحو المربّع، وستفتح أبواب المستودع قبل أن تُنهي قراءة هذا السطر.':
      'Point your phone camera at the square and the warehouse doors will open before you finish reading this line.',
    'باركود رابط اللعبة': 'Game link QR code',
    'لحظة… نتحقق من إعدادات الوردية': 'One moment — checking the shift settings',
    'تدرّب على مناولة الشحن الجوي وسلامة المستودع وفق IATA DGR':
      'Practice air cargo handling and warehouse safety to IATA DGR',
    'تدريب شامل على عمل موظف مستودع الشحن الجوي: فرز المواد الخطرة وفصلها وفق IATA DGR، مناولة الطرود وتحميل الـULD، اكتشاف مخالفات السلامة، التعامل مع الحريق والطوارئ، وإدارة الوردية.':
      'Complete training for an air cargo warehouse employee: sorting and segregating dangerous goods to IATA DGR, handling parcels and loading ULDs, spotting safety violations, fire and emergency response, and running a shift.',
    'على رأس العمل': 'On duty',
    'اضغط داخل اللعبة لتفعيل لوحة المفاتيح': 'Click inside the game to enable the keyboard',
    'كرتوني': 'Cartoon',
    'حركات حقيقية': 'Real motion',
    'مجسّم مفصّل': 'Detailed model',
    'موظف كلاسيكي': 'Classic officer',
    'اختيار الشخصية': 'Character selection',
    'الأساسية': 'Default',
    'مجسّم واقعي': 'Realistic model',
    'خفيف وسريع': 'Light & fast',
    'تُطبَّق فوراً على اللعبة': 'Applies to the game instantly',
    'أصفر فوسفوري': 'Phosphor yellow',
    'برتقالي سلامة': 'Safety orange',
    'أخضر نيون': 'Neon green',
    'دليل الفرز السريع': 'Quick sorting guide',
    '١. اقرأ الملصق': '1. Read the label',
    'كود المناولة': 'Handling code',
    'ورقم الفئة': 'and class code',
    '٢. اختر المنطقة': '2. Pick the zone',
    'لكل شحنة منطقة واحدة فقط حسب نوعها.': 'Each shipment has exactly one zone matching its type.',
    '٣. لا تخلط': '3. Never mix',
    'الفئات المتعارضة تُفصل في حاويتين مختلفتين.': 'Conflicting classes go into two different containers.',
    '٤. الرافعة الشوكية': '4. The forklift',
    'اقترب من الرافعة يمين المستودع واضغط ✋ لقيادتها — مجموع ٦٠ ثانية في الوردية.': 'Approach the forklift on the right and press ✋ to drive it — 60 seconds per shift.',
    'الشحن العادي': 'General cargo',
    'تبريد ❄️ • قابل للتلف 🍓 • عام 📦 → منطقتها الملوّنة فقط': 'Chilled ❄️ • perishable 🍓 • general 📦 → its own coloured zone only',
    'ثلاث حاويات للمواد الخطرة': 'Three dangerous goods containers',
    'كل الحاويات تقبل جميع فئات المواد الخطرة ١–٩؛ أنت من يفرز ويختار الحاوية التي لا تسبب تعارضًا.': 'All containers accept every dangerous goods class 1–9; you choose the container that causes no conflict.',
    'مؤكسد 5.1 لا يلتقي بمشتعل': 'Oxidiser 5.1 never meets flammable',
    'لا تجمع ROX 5.1 مع RFL 3 أو RSC 4.2 في حاوية واحدة.': 'Never stow ROX 5.1 with RFL 3 or RSC 4.2 in the same container.',
    'الأكّالة 8 والفئة 4.3': 'Corrosive 8 and Class 4.3',
    'RCM 8 تُفصل عن RFW 4.3 (تتفاعل مع الماء).': 'RCM 8 is segregated from RFW 4.3 (water-reactive).',
    'الليثيوم 9 يُفصل': 'Lithium 9 is segregated',
    'RLI 9 لا تُخلط مع 3 • 4.1 • 5.1 • 2.1.': 'RLI 9 is never mixed with 3 • 4.1 • 5.1 • 2.1.',
    '1.4S و 6 و 7': '1.4S, 6 and 7',
    '1.4S خارج جدول الفرز ولا تحتاج فصلًا؛ الفئتان 6 و7 لا تتطلبان فصلًا عن المواد الخطرة الأخرى.': '1.4S is outside the chart and needs no segregation; classes 6 and 7 need none from other dangerous goods.',
    'صناديق المفاجآت': 'Surprise boxes',
    'افرزها في أي منطقة آمنة لتُفتح تلقائيًا وتكشف مكافأتها.': 'Sort them into any safe zone to open them and reveal the reward.',
    'عرض جدول الفرز الكامل (DGR 9.3.A — الطيران العُماني ساتس)': 'Show the full segregation chart (DGR 9.3.A — Oman Air SATS)',
    'الكود / الفئة': 'Code / class',
    'الوصف والمحتوى': 'Description / contents',
    'ممنوع وضعه مع:': 'Must not be stowed with:',
    'سوائل مشتعلة (وقود، دهانات)': 'Flammable liquids (fuel, paints)',
    'ROX 5.1، RLI 9، فئة 1 (عدا 1.4S)': 'ROX 5.1, RLI 9, Class 1 (except 1.4S)',
    'مواد صلبة مشتعلة': 'Flammable solids',
    'مواد تلقائية الاشتعال': 'Spontaneously combustible',
    'ROX 5.1، فئة 1': 'ROX 5.1, Class 1',
    'تتفاعل مع الماء وتطلق غازاً': 'Reacts with water, releases gas',
    'RCM 8، فئة 1': 'RCM 8, Class 1',
    'مواد مؤكسدة تزيد الاشتعال': 'Oxidisers that intensify fire',
    'RFL 3، RSC 4.2، RLI 9، فئة 1': 'RFL 3, RSC 4.2, RLI 9, Class 1',
    'بيروكسيدات عضوية': 'Organic peroxides',
    'RLI 9، فئة 1': 'RLI 9, Class 1',
    'مواد أكّالة وأحماض وبطاريات': 'Corrosives, acids and batteries',
    'RFW 4.3، فئة 1 (عدا 1.4S)': 'RFW 4.3, Class 1 (except 1.4S)',
    'فئة 1 (عدا 1.4S)': 'Class 1 (except 1.4S)',
    'غازات مشتعلة': 'Flammable gases',
    'غازات غير مشتعلة أو سامة': 'Non-flammable or toxic gases',
    'فئة 1': 'Class 1',
    'بطاريات ليثيوم أيون': 'Lithium-ion batteries',
    'فئة 1، RFG 2.1، RFL 3، RFS 4.1، ROX 5.1': 'Class 1, RFG 2.1, RFL 3, RFS 4.1, ROX 5.1',
    'مواد خطرة متنوعة': 'Miscellaneous dangerous goods',
    'لا يتطلب فصلًا': 'No segregation required',
    'ذخائر أمان': 'Safety ammunition',
    'خارج جدول الفرز — لا يتطلب فصلًا': 'Outside the chart — no segregation needed',
    'ألعاب نارية ومتفجرات': 'Fireworks and explosives',
    'كل الفئات عدا 1.4S و6 و7 و9 (وبطاريات الليثيوم 9 تُفصل)': 'All classes except 1.4S, 6, 7 and 9 (lithium 9 is segregated)',
    'مواد سامة ومعدية': 'Toxic and infectious substances',
    'لا تتطلب فصلًا وفق الجدول': 'No segregation per the table',
    'مواد مشعة': 'Radioactive material',
    'مأخوذ من IATA DGR Table 9.3.A (2023). الجدول يستثني 1.4S والفئتين 6 و7 من الفصل، ويطبّق تعارضات الفئة 9 على بطاريات الليثيوم فقط. هذا تبسيط تعليمي لا يغني عن النسخة الرسمية.': 'Based on IATA DGR Table 9.3.A (2023). The table exempts 1.4S and classes 6 and 7 from segregation, and applies Class 9 conflicts to lithium batteries only. This is a teaching simplification, not a substitute for the official document.',
    'إغلاق الدليل': 'Close guide',
    '✖ لا أعرف الرقم — إلغاء': '✖ I don\'t know it — cancel',
    '🔢 رقم الطوارئ': '🔢 Emergency number',
    'أدخل الرقم لتأكيد الإخلاء': 'Enter the number to confirm evacuation',
    '⚠️ معرفة رقم الطوارئ إلزامية لكل موظف': '⚠️ Every employee must know the emergency number',
    'توجّه إلى منطقة التجمع على يمينك ➡': 'Head to the muster point on your right ➡',
    'منطقة التجمع ➡': 'Muster point ➡',
    '🚨 إنذار حريق — FIRE ALARM': '🚨 FIRE ALARM',
    '🦺 المفتش': '🦺 Inspector',

    /* ---- world labels ---- */
    'منطقة التجمع': 'MUSTER POINT',
    'رقم الطوارئ الداخلي • EMERGENCY NUMBER': 'EMERGENCY NUMBER',
    '— فارغة —': '— empty —',
    '🚭 ممنوع التدخين': '🚭 NO SMOKING',
    '⚠️ منطقة مواد خطرة': '⚠️ DGR AREA',
    '✈️ مخرج الطيران': '✈️ AIRSIDE',
    '🚚 رصيف التحميل': '🚚 LOADING DOCK',
    'تبريد': 'CHILLED',
    'قابلة للتلف': 'PERISHABLE',
    'شحن عام': 'GENERAL',
    'حاوية خطرة ١': 'DGR 1',
    'حاوية خطرة ٢': 'DGR 2',
    'حاوية خطرة ٣': 'DGR 3',
    'لقاحات مبردة': 'Chilled vaccines',
    'أسماك طازجة': 'Fresh fish',
    'أنسولين وأدوية': 'Insulin & medicine',
    'فراولة طازجة': 'Fresh strawberries',
    'زهور مقطوفة': 'Cut flowers',
    'مخبوزات طازجة': 'Fresh bakery',
    'ملابس قطنية': 'Cotton clothing',
    'كتب ومطبوعات': 'Books & print',
    'ألعاب أطفال': 'Children toys',
    'ذخائر خفيفة': 'Light ammunition',
    'ألعاب نارية': 'Fireworks',
    'غاز البترول المسال': 'Liquefied petroleum gas',
    'غاز الهيليوم المضغوط': 'Compressed helium',
    'غاز الكلور السام': 'Toxic chlorine gas',
    'وقود طائرات كيروسين': 'Jet kerosene',
    'دهانات ومذيبات نفطية': 'Paints & solvents',
    'أعواد فسفور وكبريت': 'Phosphorus matches',
    'فحم نباتي منشط': 'Activated charcoal',
    'كاربيد الكالسيوم': 'Calcium carbide',
    'نترات الأمونيوم المؤكسدة': 'Ammonium nitrate',
    'بيروكسيد عضوي مثبت': 'Stabilised organic peroxide',
    'مبيدات زرنيخية سامة': 'Arsenic pesticides',
    'عينات فيروسية معدية': 'Infectious virus samples',
    'نظائر يود طبية مشعة': 'Radioactive iodine',
    'حمض الكبريتيك المركز': 'Concentrated sulphuric acid',
    'بطاريات أحماض سائلة': 'Wet acid batteries',
    'بطاريات ليثيوم أيون': 'Lithium-ion batteries',
    'ثلج جاف كربوني': 'Dry ice',
    'صندوق مفاجآت': 'Surprise box',
    'جسم غريب': 'Foreign object',
    'غبار وأجسام غريبة': 'FOD',
    'مادة خطرة': 'Dangerous good',
    'طرد عادي': 'Regular parcel',

    /* ---- gameplay strings ---- */
    'تهيئة محرّك الرسم ثلاثي الأبعاد...': 'Starting the 3D engine...',
    'تسخين الشيدرات والمؤثرات...': 'Warming up shaders and effects...',
    'اكتمل التجهيز — لحظة واحدة...': 'Ready — just a moment...',
    '🔥 وضع الحمى! النقاط مضاعفة ×2': '🔥 Fever mode! Score ×2',
    '🐢 الحزام يبطؤ ٣٠ ثانية': '🐢 Belt slowed for 30s',
    '🎁 مفاجأة: +12 ثانية': '🎁 Surprise: +12 seconds',
    '🎁 مفاجأة: +60 نقطة': '🎁 Surprise: +60 points',
    '🎁 مفاجأة: كومبو ×8 🔥': '🎁 Surprise: combo ×8 🔥',
    '🎁 مفاجأة: الحزام يبطؤ ٨ ثوانٍ 🐢': '🎁 Surprise: belt slowed 8s 🐢',
    '💥 مفاجأة سيئة: -6 ثوانٍ': '💥 Bad surprise: −6 seconds',
    '☠️ انفجر طرد مبرّد قبل فرزه!': '☠️ A chilled parcel spoiled before sorting!',
    '🔩 سقط جسم غريب FOD!': '🔩 A FOD object dropped!',
    '⚠️ رافعة متهورة تعبر المستودع!': '⚠️ A reckless forklift is crossing the warehouse!',
    '😨 اصطدام! حركة أبطأ مؤقتًا': '😨 Hit! Movement slowed for a while',
    '🔩 ضعه في صندوق FOD الأحمر': '🔩 Put it in the red FOD bin',
    'هذا الصندوق للأجسام الغريبة FOD فقط': 'This bin is for FOD objects only',
    '🚜 قُد الرافعة الشوكية — المتبقي': '🚜 Driving the forklift — left:',
    '🚜 نزلت من الرافعة': '🚜 Left the forklift',
    '⏱ انتهت مدة قيادة الرافعة (٦٠ ثانية)': '⏱ Forklift driving time is over (60s)',
    '✔ جمع الجسم الغريب': '✔ FOD collected',
    '✔ فرز متوافق': '✔ Compatible sort',
    '✔ +': '✔ +',
    'هذه الحاوية مخصصة فقط للمواد الخطرة (DGR)!': 'This container is for dangerous goods (DGR) only!',
    'منطقة فرز غير مطابقة لنوع الشحنة!': 'This zone does not match the shipment type!',
    'في مناطق الشحن العادي! ضعها في إحدى حاويات المواد الخطرة.': 'in general cargo zones! Use one of the DGR containers.',
    '🦺 مخالفة -15': '🦺 Fine −15',
    '📋 المفتش: طرد متروك خارج المنطقة المخصصة! (-15 و -4 ث)': '📋 Inspector: parcel left outside its designated area! (−15 and −4s)',
    '🚨 إنذار حريق — توجّه يميناً إلى منطقة التجمع': '🚨 Fire alarm — head right to the muster point',
    '✔ +': '✔ +',
    '🔢 أدخل رقم الطوارئ لتأكيد الإخلاء': '🔢 Enter the emergency number to confirm evacuation',
    '✅ تم تأكيد الإخلاء +': '✅ Evacuation confirmed +',
    '✅ اكتمل الإخلاء — استؤنفت الوردية': '✅ Evacuation complete — shift resumed',
    '✖ رقم غير صحيح — حاول مرة أخرى': '✖ Wrong number — try again',
    '⚠️ معرفة رقم الطوارئ إلزامية لكل موظف — راجع لوحة الطوارئ في المستودع': '⚠️ Every employee must know the emergency number — check the board in the warehouse',
    '⏱ انتهت مهلة الإخلاء — استؤنفت الوردية': '⏱ Evacuation timeout — shift resumed',
    '⏱ أُغلق إدخال الرقم — استؤنفت الوردية': '⏱ Number entry closed — shift resumed',
    'انتهت الوردية': 'Shift over',
    'الرتبة:': 'Rank:',
    'النقاط': 'Score',
    'طرود مصنّفة': 'Parcels sorted',
    'دقة IATA': 'IATA accuracy',
    'أطول سلسلة': 'Best streak',
    'أفضل نتيجة:': 'Best score:',
    'لوحة المتصدرين:': 'Leaderboard:',
    'لم تُصنّف أي طرد هذه الوردية — جرّب مرة أخرى!': 'No parcels sorted this shift — try again!',
    'أداء قوي — حافظ على الدقة مع السرعة في الوردية القادمة.': 'Strong performance — keep accuracy and speed next shift.',
    'راجع دليل الفرز السريع ثم عُد لكسر رقمك.': 'Review the quick sorting guide, then come back to beat your record.',
    'رقم قياسي جديد!': 'New record!',
    'وردية جديدة': 'New shift',
    'الدليل': 'Guide',
    'الغلاف': 'Shell',
    'العودة إلى الغلاف': 'Back to wrapper',
    'خبير DGR معتمد': 'Certified DGR expert',
    'مشرف فرز متمكن': 'Skilled sorting supervisor',
    'فني مستودع واعد': 'Promising warehouse technician',
    'متدرب قيد التأهيل': 'Trainee in qualification',
    'نقطة': 'pts',
    'إعادة اللعب': 'Play again',
    'دليل الفرز': 'Sorting guide',
    '⏸ إيقاف مؤقت': '⏸ Paused',
    '⏸ اللعبة متوقفة — اضغط في أي مكان للمتابعة': '⏸ Game paused — press anywhere to resume',
    'جولة تعريفية — بلا غرامات': 'Intro round — no fines',
    'جولة تعريفية — لن تصطدم بك': 'Intro round — it won\'t hit you',
    'المفتش': 'Inspector',
    'سؤال': 'Question',
    'اضغط 1 أو 2 أو 3 للإجابة': 'Press 1, 2 or 3 to answer',
    'الرافعة الشوكية': 'Forklift',
    'يغرّم كل طرد متروك خارج مناطق الفرز.': 'Fines every parcel left outside the sorting zones.',
    'تُسقط أجساماً غريبة (FOD)؛ اجمعها وضعها في الصندوق الأحمر.': 'Drops foreign objects (FOD); collect them and put them in the red bin.',
    '⚡ تدفق سريع!': '⚡ Rush hour!',
    'ثلاث شحنات متتابعة على الحزام — ركّز وسرّع الفرز.': 'Three shipments in a row on the belt — focus and sort faster.',
    '🎓 المرحلة': '🎓 Stage',
    '🏁 المرحلة ٤ • مستوى الخبراء — مواد خطرة فقط': '🏁 Stage 4 • Expert level — dangerous goods only',
    '🚀 المرحلة ٢: إيقاع العمل والطرود الباردة': '🚀 Stage 2: work rhythm and chilled parcels',
    '⚡ المرحلة ٣: الضغط وساعات الذروة': '⚡ Stage 3: pressure and rush hours',
    '💥 المرحلة ٤: مستوى الخبراء — مواد خطرة فقط': '💥 Stage 4: expert level — dangerous goods only',
    '🎓 المرحلة ١: التعريف والأساسيات — التقط وافرز': '🎓 Stage 1: intro and basics — pick up and sort',
    'تم تخطي الإرشادات — بالتوفيق!': 'Tutorial skipped — good luck!',
    '+50 و +15 ث ⏱': '+50 & +15s ⏱',
    '−10 −2 ث': '−10, −2s',
    '−15 🦺 مخالفة': '−15 🦺 violation',
    '+75 ❄️ +5 ث': '+75 ❄️ +5s',
    '⚡ إنقاذ +25': '⚡ Last-second save +25',
    '⚡ التقاط في اللحظة الأخيرة +25': '⚡ Last-second pick up +25',
    '⚠️ فاتتك مادة خطرة!': '⚠️ You missed a dangerous good!',
    'فاتك طرد!': 'You missed a parcel!',
    'بدون خصم': 'no penalty',
    'مادة خطرة فاتت': 'Dangerous good missed',
    'طرد فات': 'Parcel missed',
    '🚜 القيادة:': '🚜 Driving:',
    'ث • اضغط هنا للنزول': 's • tap to get off',
    'المحتوى': 'Contents',
    'من': 'of',
    'ثانية': 's',
    'ث': 's',
    '🎮 الحركة [WASD أو الأسهم] • الالتقاط/التفاعل [E أو F أو مسافة] • الإسقاط السريع [Q/X] • الجري [Shift] • الاندفاع [Enter] • الإيقاف [Esc]': '🎮 Move [WASD / arrows] • Pick up [E/F/Space] • Quick drop [Q/X] • Sprint [Shift] • Dash [Enter] • Pause [Esc]',
    'اضغط': 'Press',
    'أو': 'or',
    'للمتابعة.': 'to resume.',
    '🧭 الفرز': '🧭 Sorting',
    '🏆 النقاط والمكافآت': '🏆 Points & rewards',
    'أقسام الدليل': 'Guide sections',
    '➕ تكسب نقاطاً': '➕ You earn points',
    '➖ تخسر نقاطاً': '➖ You lose points',
    '🎲 أحداث الوردية والمفاجآت': '🎲 Shift events & surprises',
    '⭐ الخبرة والرتب وفتح الشخصيات': '⭐ XP, ranks & unlocking characters',
    'فرز طرد عادي صحيح': 'Correct regular sort',
    'فرز مادة خطرة صحيح': 'Correct dangerous-goods sort',
    'الكومبو: كل 3 فرزات متتالية ترفع المضاعف': 'Combo: every 3 sorts in a row raise the multiplier',
    'سلسلة أطول من 4 فرزات': 'Chain longer than 4 sorts',
    '+5 لكل فرزة إضافية': '+5 per extra sort',
    'رقصة باليه: 3 فرزات وأنت تتحرك بلا توقف': 'Ballet: 3 sorts while moving non-stop',
    'وضع الحمى: كل 10 فرزات متتالية': 'Fever mode: every 10 sorts in a row',
    'فرز طرد مبرّد قبل أن ينفجر': 'Sort a chilled parcel before it spoils',
    'امتلاء حاوية المواد الخطرة وشحنها': 'Fill and ship a hazmat container',
    'جسم غريب FOD في الصندوق الأحمر': 'FOD into the red bin',
    'ويرفع مستوى الاندفاع': 'and raises your dash level',
    'التقاط طرد في اللحظة الأخيرة': 'Last-second pickup',
    'رفض طرد CAO عند سؤال المفتش': 'Refuse a CAO parcel when the inspector asks',
    'إجابة صحيحة على سؤال المفتش': 'Correct answer to the inspector\'s question',
    'تشغيل الحزام بعد الانسداد': 'Restart the belt after a jam',
    'غرفة التجميد: فتح الباب ثم إدخال الطرد': 'Freezer: unlock the door, then load the parcel',
    'الرافعة: حل لغز البطاقات ثم توصيل الطرد الثقيل': 'Forklift: solve the card puzzle, then deliver the heavy parcel',
    'خطة تحميل ULD: منصة رحلة ركاب بلا تجاور ممنوع وبتنزيل شحنات CAO': 'ULD load plan: a passenger-flight pallet with no forbidden neighbours and CAO off-loaded',
    'محطة ULD يسار المستودع: اقترب واضغط ✋ متى شئت • 90 ثانية • مرة في الوردية': 'ULD station on the left side: walk up and press ✋ any time • 90 seconds • once per shift',
    'خطة ULD: انتهاء الوقت أو تركها': 'ULD plan: time runs out or abandoned',
    'الاعتماد الخاطئ يخصم 12 ثانية من مهلتها': 'A wrong approval costs 12 seconds of its timer',
    'حيوان حي': 'Live animal',
    'أغذية طازجة': 'Fresh food',
    'الطوارئ: الكود الصحيح ثم الوقوف في منطقة التجمع': 'Emergency: right code, then stand at the muster point',
    'النجاة من الرافعة المتهورة في اللحظة الأخيرة': 'Last-second escape from the reckless forklift',
    'طرد في منطقة خطأ': 'Parcel in the wrong zone',
    'خلط فئات متعارضة (IATA)': 'Mixing incompatible classes (IATA)',
    'فاتك طرد على الحزام': 'A parcel slipped off the belt',
    'انفجار طرد مبرّد قبل فرزه': 'A chilled parcel spoiled before sorting',
    'مخالفة المفتش: طرد متروك خارج منطقته': 'Inspector fine: parcel left outside its zone',
    'تحميل طرد CAO بدل رفضه': 'Loading a CAO parcel instead of refusing it',
    'إجابة خاطئة على سؤال المفتش': 'Wrong answer to the inspector\'s question',
    'غرفة التجميد: انتهاء مهلة اللغز أو فوات الطرد': 'Freezer: puzzle timeout or missed parcel',
    'المهلة 45 ثانية': '45-second limit',
    'لغز الرافعة: انتهاء الدقيقة أو إغلاقه قبل الحل': 'Forklift puzzle: minute runs out or closed early',
    'أي خطأ فرز يصفّر الكومبو والسلسلة والرقصة ويُنقص مستوى الاندفاع. النقاط لا تنزل تحت الصفر.': 'Any wrong sort resets combo, chain and ballet, and lowers your dash level. Score never goes below zero.',
    'حيوان أليف هارب: أمسكه وضعه في القفص الأصفر': 'Loose pet: catch it and put it in the yellow cage',
    'اقترب واضغط ✋ • أنزل الطرد أولاً • سريع في البداية ثم يتعب • الكلب أصعب من القطة • 45 ثانية، وهروبه بلا خصم': 'Get close and press ✋ • put your parcel down first • fast at first, then tires • dogs are harder than cats • 45s, no penalty if it escapes',
    'شحنة VIP: افرزها صحيحاً خلال 20 ثانية': 'VIP shipment: sort it correctly within 20s',
    'ذروة الشحن: الحزام أسرع مدة 25 ثانية': 'Peak hour: faster belt for 25s',
    'انقطاع الكهرباء: إضاءة خافتة مدة 22 ثانية': 'Power cut: dim lights for 22s',
    'موجة حر: الطرود المبرّدة تفسد أسرع مدة 30 ثانية': 'Heatwave: chilled parcels spoil faster for 30s',
    'عاصفة: الرافعة أبطأ على الأرض المبتلة مدة 30 ثانية': 'Storm: slower forklift on the wet floor for 30s',
    'صندوق المفاجآت: افرزه في أي منطقة آمنة': 'Mystery box: sort it into any safe zone',
    'أو +12 ث • كومبو ×5 • حزام أبطأ 8 ث • أو مفاجأة سيئة −6 ث': 'or +12s • combo ×5 • slower belt 8s • or a bad surprise −6s',
    'نهاية كل وردية: نقاطك ÷ 4 خبرة (حتى 300)': 'End of each shift: score ÷ 4 as XP (max 300)',
    '3 مهام يومية: 120–200 خبرة لكل مهمة': '3 daily missions: 120–200 XP each',
    'إنهاء المهام الثلاث: +150 خبرة إضافية': 'Finish all three: +150 bonus XP',
    '20 قراراً صحيحاً متتالياً في المواد الخطرة = شهادة DGR': '20 correct dangerous-goods calls in a row = DGR certificate',
    'الرتبة': 'Rank',
    'خبرة': 'XP',
    'تفتح لك': 'Unlocks',
    '🔰 متدرب': '🔰 Trainee',
    '📦 مناول شحن': '📦 Cargo Handler',
    '🧰 مناول أول': '🧰 Senior Handler',
    '🔍 مفتش مساعد': '🔍 Assistant Inspector',
    '🎖️ مشرف وردية': '🎖️ Shift Supervisor',
    '👑 مدير العمليات': '👑 Operations Chief',
    'العامل + تيمي + سترة برتقالية': 'Worker + Timmy + orange vest',
    'سترة صفراء فوسفورية': 'Hi-vis yellow vest',
    'سترة خضراء + حلقة نيون لزر التسريع': 'Green vest + neon boost ring',
    '🤖 شخصية الروبوت + سترة زرقاء': '🤖 Robot character + blue vest',
    '⚽ شخصية لاعب كرة القدم + سترة زرقاء': '⚽ Footballer character + blue vest',
    'لاعب كرة القدم': 'Footballer',
    'رياضي': 'Athlete',
    '🛡️ شخصية فانغارد + حلقة ذهبية': '🛡️ Vanguard character + gold ring',
    'سترة ذهبية': 'Gold vest',
    'تتقدم المرحلة عند 150 ثم 350 ثم 650 نقطة. التقدير: B عند بلوغ المرحلة ٣ (350+) • A عند بلوغ المرحلة ٤ (650+) بدقة 80% • S عند 1000+ بدقة 90%.': 'Stages advance at 150, 350 and 650 pts. Grade: B on reaching stage 3 (350+) • A on reaching stage 4 (650+) with 80% accuracy • S at 1000+ with 90%.'
  };

  var lang = 'ar';
  var store = [];
  var collected = false;

  function norm(s) { return String(s).replace(/\s+/g, ' ').trim(); }
  function lookup(s) { var k = norm(s); return Object.prototype.hasOwnProperty.call(EN, k) ? EN[k] : null; }
  function t(s) { if (lang !== 'en') return s; var v = lookup(s); return v === null ? s : v; }
  function T(ar, en) { return lang === 'en' ? en : ar; }

  function collect() {
    if (collected) return;
    collected = true;
    var titleEl = document.querySelector('title');
    if (titleEl && AR.test(document.title)) store.push({ title: document.title });
    var metas = document.querySelectorAll('meta[content]');
    for (var i = 0; i < metas.length; i++) {
      var c = metas[i].getAttribute('content');
      if (c && AR.test(c)) store.push({ el: metas[i], attr: 'content', orig: c });
    }
    if (document.body) {
      var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
      var n;
      while ((n = walker.nextNode())) {
        if (n.nodeValue && AR.test(n.nodeValue)) store.push({ node: n, orig: n.nodeValue });
      }
      var attrs = ['title', 'aria-label', 'placeholder', 'alt'];
      var els = document.body.querySelectorAll('[title],[aria-label],[placeholder],[alt]');
      for (var j = 0; j < els.length; j++) {
        for (var a = 0; a < attrs.length; a++) {
          var v = els[j].getAttribute(attrs[a]);
          if (v && AR.test(v)) store.push({ el: els[j], attr: attrs[a], orig: v });
        }
      }
    }
  }

  function apply() {
    var en = lang === 'en';
    for (var i = 0; i < store.length; i++) {
      var it = store[i];
      if (it.title) { var tt = en ? lookup(it.title) : null; document.title = tt || it.title; continue; }
      if (it.attr) { var av = en ? lookup(it.orig) : null; it.el.setAttribute(it.attr, av || it.orig); continue; }
      var orig = it.orig, key = orig.trim(), val = en && key ? lookup(key) : null;
      if (!val) { it.node.nodeValue = orig; continue; }
      var at = orig.indexOf(key);
      it.node.nodeValue = orig.slice(0, at) + val + orig.slice(at + key.length);
    }
    var html = document.documentElement;
    html.lang = lang;
    html.dir = en ? 'ltr' : 'rtl';
    var metaDir = document.querySelector('.hero, .ov');
    if (metaDir) metaDir.style.direction = en ? 'ltr' : '';
  }

  function boot() { collect(); apply(); }

  function readLang() {
    try {
      var q = new URLSearchParams(location.search).get('lang');
      if (q === 'en' || q === 'ar') return q;
    } catch (e) {}
    try {
      var s = localStorage.getItem(LS_KEY);
      if (s === 'en' || s === 'ar') return s;
    } catch (e) {}
    return 'ar';
  }

  function setLang(l) {
    lang = l === 'en' ? 'en' : 'ar';
    try { localStorage.setItem(LS_KEY, lang); } catch (e) {}
    collect();
    apply();
    try { root.dispatchEvent(new CustomEvent('i18n:change', { detail: { lang: lang } })); } catch (e) {}
  }

  lang = readLang();
  if (lang === 'en') { document.documentElement.lang = 'en'; document.documentElement.dir = 'ltr'; }

  root.I18N = {
    get lang() { return lang; },
    t: t,
    T: T,
    setLang: setLang,
    handle: function () { collect(); apply(); }
  };

  root.t = t;
  root.T = T;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window);
