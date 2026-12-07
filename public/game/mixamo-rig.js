/* ===== عامل المستودع (Mixamo): مجسّم بهيكل عظمي + حركات حقيقية مسجّلة =====
   الملف game/models/mixamo-worker.glb يضم الشخصية وخمس حركات "In Place":
   idle · jog · run · carry_idle · carry_jog. اللعبة تحرّك الجسم، وهنا نختار الحركة
   ونمزج بينها بسلاسة ونضبط سرعة تشغيلها على سرعة المشي الفعلية فلا تنزلق القدمان. */
(function () {
  "use strict";

  var TARGET_H = 3.1;   // قامة الشخصية: متناسبة مع الرافعة والطرود والرفوف
  // سرعة اللعبة (وحدة/ث) التي تطابق كل حركة عند سرعة تشغيل 1.0
  var NATURAL = { jog: 7.05, run: 9.55, carry_jog: 5.35 };   // سرعات الحركة الأصلية × (3.1/3.6) لأن الجسم أصغر
  var FADE = 0.22;

  /* opts (لشخصيات غير Mixamo مثل الروبوت): clips {idle,jog,run,carry_idle,carry_jog,sit: اسم المقطع الأصلي},
     natural {jog,run,carry_jog}, hands [يسار, يمين] (أسماء العظام), carryArm {bones,axis,ang} لرفع الذراعين أمام الجسم عند الحمل */
  function load(url, onProgress, opts) {
    opts = opts || {};
    return new Promise(function (resolve, reject) {
      if (!THREE.GLTFLoader) return reject(new Error('GLTFLoader missing'));
      new THREE.GLTFLoader().load(url, function (gltf) {
        try {
          var model = gltf.scene;
          model.traverse(function (o) {
            if (o.isMesh || o.isSkinnedMesh) {
              o.castShadow = true;
              o.frustumCulled = false;
              var mats = [].concat(o.material);
              // أغلب الأجزاء تتشارك مادة واحدة (خامة الجسم)، فلا نلوّن جزءاً بعينه هنا
              mats.forEach(function (m) {
                if ('metalness' in m) m.metalness = 0;
                if ('roughness' in m) m.roughness = 0.75;
                if (m.emissive) m.emissive.setHex(0x000000);
                if (m.map && m.color) m.color.setHex(0xffffff);   // FBX يصدّر لوناً رمادياً 0.8 يعتّم الخامة
                if (/Eyelashes|Hair/.test(o.name)) { m.alphaTest = 0.4; m.side = THREE.DoubleSide; }
                m.needsUpdate = true;
              });
            }
          });
          /* ألوان الملابس: الأجزاء تتشارك خامة الجسم، فنعطي كل قطعة نسخة مادة خاصة تستبدل
             لون الخامة باللون المطلوب مع إبقاء ظلال الطيّات (من سطوع الخامة) وخريطة التضاريس.
             القيم بالفضاء الخطي: قميص أبيض · بنطال كحلي · حذاء أسود. */
          /* اللون قابل للتغيير وقت اللعب (uTint/uMix): سترة الرتبة وأزياء الشخصيات المشتقة من العامل.
             mix=0 يُبقي لون الخامة الأصلي (السترة البرتقالية والخوذة)، و keep يحفظ الأجزاء الساطعة جداً
             (الأشرطة العاكسة في السترة) بلونها الفضي. */
          var OUTFIT = [
            { part: 'Shirt', re: /Shirt/, rgb: [0.86, 0.86, 0.86], mix: 1, lo: 0.72, keep: 2, rough: 0.85 },
            { part: 'Pants', re: /Pants/, rgb: [0.0065, 0.010, 0.032], mix: 1, lo: 0.6, keep: 2, rough: 0.9 },
            { part: 'Boots', re: /Boots/, rgb: [0.018, 0.018, 0.02], mix: 1, lo: 0.55, keep: 2, rough: 0.42 },
            { part: 'Vest', re: /Vest/, rgb: [1, 1, 1], mix: 0, lo: 0.5, keep: 0.42, rough: 0.7 },
            { part: 'Helmet', re: /Helmet|Hat|Cap/, rgb: [1, 1, 1], mix: 0, lo: 0.55, keep: 2, rough: 0.35 }
          ];
          var outfitU = {};   // part → [uniforms...]
          model.traverse(function (o) {
            if (!o.isMesh) return;
            OUTFIT.forEach(function (c) {
              if (!c.re.test(o.name)) return;
              var m = o.material.clone();
              m.color.setHex(0xffffff); m.roughness = c.rough;
              var U = { uTint: { value: new THREE.Color(c.rgb[0], c.rgb[1], c.rgb[2]) }, uMix: { value: c.mix } };
              (outfitU[c.part] = outfitU[c.part] || []).push({ U: U, def: c });
              m.onBeforeCompile = function (sh) {
                sh.uniforms.uTint = U.uTint; sh.uniforms.uMix = U.uMix;
                sh.fragmentShader = 'uniform vec3 uTint;\nuniform float uMix;\n' + sh.fragmentShader.replace('#include <map_fragment>', [
                  '#ifdef USE_MAP',
                  '  vec4 texelColor = mapTexelToLinear( texture2D( map, vUv ) );',
                  '  float lum = dot( texelColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );',
                  '  vec3 tinted = uTint * ( ' + c.lo.toFixed(2) + ' + ' + (1 - c.lo).toFixed(2) + ' * smoothstep( 0.0, 0.06, lum ) );',
                  '  tinted = mix( tinted, texelColor.rgb, smoothstep( ' + c.keep.toFixed(2) + ', ' + (c.keep + 0.2).toFixed(2) + ', lum ) );',
                  '  diffuseColor.rgb *= mix( texelColor.rgb, tinted, uMix );',
                  '#endif'
                ].join('\n'));
              };
              m.customProgramCacheKey = function () { return 'outfit-' + c.part; };
              o.material = m;
            });
          });
          /* parts: { Vest: 0xRRGGBB | null, Helmet, Shirt, Pants, Boots } — null أو غياب الجزء يعيده إلى لونه الافتراضي */
          function setOutfit(parts) {
            parts = parts || {};
            Object.keys(outfitU).forEach(function (part) {
              var hex = parts[part];
              outfitU[part].forEach(function (e) {
                if (hex === null || hex === undefined) { e.U.uTint.value.setRGB(e.def.rgb[0], e.def.rgb[1], e.def.rgb[2]); e.U.uMix.value = e.def.mix; }
                else { e.U.uTint.value.setHex(hex).convertSRGBToLinear(); e.U.uMix.value = 1; }
              });
            });
          }
          model.updateMatrixWorld(true);
          var box = new THREE.Box3().setFromObject(model);
          var h = Math.max(0.1, box.max.y - box.min.y), sc = TARGET_H / h;
          model.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
          var root = new THREE.Group();
          root.scale.setScalar(sc);
          root.add(model);
          root.updateMatrixWorld(true);

          var mixer = new THREE.AnimationMixer(model);
          var actions = {};
          (gltf.animations || []).forEach(function (clip) {
            // نُبقي الحركة في مكانها: نزيل أي إزاحة أفقية للحوض قد تبقى في المقطع
            clip.tracks.forEach(function (t) {
              if (/Hips\.position$/.test(t.name)) {
                var v = t.values, x0 = v[0], z0 = v[2];
                for (var i = 0; i < v.length; i += 3) { v[i] = x0; v[i + 2] = z0; }
              }
            });
            var a = mixer.clipAction(clip);
            a.enabled = true; a.setEffectiveWeight(0); a.play();
            actions[clip.name.replace(/^.*\|/, '')] = a;   // "RobotArmature|Robot_Idle" → "Robot_Idle"
          });
          if (opts.clips) Object.keys(opts.clips).forEach(function (k) { if (actions[opts.clips[k]]) actions[k] = actions[opts.clips[k]]; });
          if (!actions.idle) throw new Error(url + ': idle clip missing');
          var nat = opts.natural || NATURAL;

          /* وضع الجلوس (قيادة الرافعة): نُبقي حركة الوقوف الحيّة ثم نلوي الفخذين والركبتين والذراعين فوقها.
             الزوايا قابلة للضبط من اللعبة عبر inst.sitCfg. */
          var sb = {};
          model.traverse(function (o) {
            var m = /(Left|Right)(UpLeg|Leg|Foot|Arm|ForeArm|Hand)$/.exec(o.name);
            if (m && o.isBone) sb[m[1] + m[2]] = o;
            if (o.isBone && /mixamorigNeck$/.test(o.name)) sb.Neck = o;
            if (o.isBone && /mixamorigHips$/.test(o.name)) sb.Hips = o;
          });
          /* ===== حمل الطرد بالذراعين (opts.carryIK) =====
             فوق حركة الأرجل (وقوف أو جري) نثني الذراعين بـ IK بعظمتين: الكفّان على جانبي الطرد عند أسفل الصدر،
             والمرفقان للأسفل والخارج. أبعاد الحمل من طول ذراع الشخصية نفسها. الوزن ينعّم الدخول والخروج. */
          var cIK = opts.carryIK || null, ikK = 0, ikR = null;
          var iv = {}; ['a', 'b', 'c', 't', 'p', 'u', 'v', 'w', 'f', 'l', 'r0'].forEach(function (k) { iv[k] = new THREE.Vector3(); });
          var iq = new THREE.Quaternion(), iq2 = new THREE.Quaternion(), iq3 = new THREE.Quaternion();
          function ikRotWorld(bone, q) {
            bone.getWorldQuaternion(iq2); iq2.premultiply(q);
            bone.parent.getWorldQuaternion(iq3);
            bone.quaternion.copy(iq3.invert().multiply(iq2));
            bone.updateMatrixWorld(true);
          }
          function ikArm(up, fo, ha, t, pole) {
            up.getWorldPosition(iv.a); fo.getWorldPosition(iv.b); ha.getWorldPosition(iv.c);
            var l1 = iv.a.distanceTo(iv.b), l2 = iv.b.distanceTo(iv.c);
            var d = Math.min(l1 + l2 - 1e-3, Math.max(Math.abs(l1 - l2) + 1e-3, iv.a.distanceTo(t)));
            iv.u.subVectors(iv.a, iv.b).normalize(); iv.v.subVectors(iv.c, iv.b).normalize();
            var cur = Math.acos(Math.max(-1, Math.min(1, iv.u.dot(iv.v))));
            var wnt = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2))));
            iv.w.crossVectors(iv.u, iv.v); if (iv.w.lengthSq() < 1e-8) iv.w.set(1, 0, 0); iv.w.normalize();
            iq.setFromAxisAngle(iv.w, wnt - cur); ikRotWorld(fo, iq);
            ha.getWorldPosition(iv.c);
            iv.u.subVectors(iv.c, iv.a).normalize(); iv.v.subVectors(t, iv.a).normalize();
            iq.setFromUnitVectors(iv.u, iv.v); ikRotWorld(up, iq);
            // لفّ الذراع حول محورها ليتجه المرفق نحو القطب
            fo.getWorldPosition(iv.b);
            var ax = iv.v;
            iv.u.subVectors(iv.b, iv.a); iv.u.addScaledVector(ax, -iv.u.dot(ax)).normalize();
            iv.p.subVectors(pole, iv.a); iv.p.addScaledVector(ax, -iv.p.dot(ax)).normalize();
            var ang = Math.acos(Math.max(-1, Math.min(1, iv.u.dot(iv.p))));
            if (iv.w.crossVectors(iv.u, iv.p).dot(ax) < 0) ang = -ang;
            if (isFinite(ang)) { iq.setFromAxisAngle(ax, ang); ikRotWorld(up, iq); }
          }
          function ikSetup() {
            if (ikR || !cIK) return;
            var L = { up: sb.LeftArm, fo: sb.LeftForeArm, ha: sb.LeftHand }, Rr = { up: sb.RightArm, fo: sb.RightForeArm, ha: sb.RightHand };
            if (!L.up || !L.fo || !L.ha || !Rr.up || !Rr.fo || !Rr.ha) { cIK = null; return; }
            root.updateMatrixWorld(true);
            L.up.getWorldPosition(iv.a); L.fo.getWorldPosition(iv.b); L.ha.getWorldPosition(iv.c);
            var len = iv.a.distanceTo(iv.b) + iv.b.distanceTo(iv.c);
            var s0 = root.getWorldScale(iv.r0).y || 1;
            root.worldToLocal(iv.a.clone());
            ikR = { L: L, R: Rr, len: len / s0, sy: root.worldToLocal(iv.a.clone()).y };
          }
          // أين تكون الكفّان (بإحداثيات root): ارتفاع أسفل الصدر، أمامه قليلاً، بعرض الطرد
          function ikTargets() {
            var Ln = ikR.len;
            /* عند الجري يميل الجذع للأمام: ندفع اليدين والطرد معه بنسبة leanK فيبقى المرفقان منثنيين والطرد ملاصقاً للصدر بدل أن يخترقه الجسم */
            var lean = 0;
            if (cIK.leanK && sb.Neck && sb.Hips) { sb.Neck.getWorldPosition(iv.a); sb.Hips.getWorldPosition(iv.b); root.worldToLocal(iv.a); root.worldToLocal(iv.b); lean = Math.max(0, iv.a.z - iv.b.z + 0.077) * cIK.leanK; }
            return { y: ikR.sy - (cIK.drop || 0.62) * Ln, f: (cIK.fwd || 0.5) * Ln + lean, hw: cIK.half || 0.3 };
          }
          /* أصابع مقبوضة على جانبي الطرد: تُلفّ كل سلاميات الأصابع بقدر ثابت بدل الكف المفتوح */
          var fgB = null, fgQ = new THREE.Quaternion(), fgAx = new THREE.Vector3();
          function curlFingers(k) {
            if (!cIK || !cIK.curl) return;
            if (!fgB) { fgB = []; model.traverse(function (o) { var m = /^mixamorig(Left|Right)Hand(Thumb|Index|Middle|Ring|Pinky)([123])$/.exec(o.name); if (m && o.isBone) fgB.push({ b: o, sg: m[1] === 'Left' ? 1 : -1, th: m[2] === 'Thumb', n: +m[3] }); }); }
            var c = cIK.curl;
            fgB.forEach(function (e) {
              var a = (e.th ? c.thumb : c.fing) * (e.n === 1 ? 0.8 : 1) * k;
              var ax = e.th ? c.thumbAxis : c.axis;
              fgAx.set(ax[0], ax[1], ax[2]);
              fgQ.setFromAxisAngle(fgAx, a * (c.mirror ? e.sg : 1));
              e.b.quaternion.multiply(fgQ);
            });
          }
          function applyCarryIK(k, T) {
            ikSetup(); if (!ikR || k < 0.01) return;
            T = T || ikTargets();
            var saved = [ikR.L.up, ikR.L.fo, ikR.R.up, ikR.R.fo].map(function (b) { return b.quaternion.clone(); });
            root.updateMatrixWorld(true);
            [[ikR.L, 1], [ikR.R, -1]].forEach(function (e) {
              var A = e[0], sg = e[1];
              // نموذج Mixamo ينظر إلى +z ويساره +x في إحداثياته المحلية
              iv.t.set(sg * T.hw, T.y, T.f); root.localToWorld(iv.t);
              A.up.getWorldPosition(iv.a);
              var pl = root.worldToLocal(iv.a.clone());
              iv.l.set(pl.x + sg * 0.9, pl.y - 1.1, pl.z - 0.4); root.localToWorld(iv.l);
              ikArm(A.up, A.fo, A.ha, iv.t, iv.l.clone());
            });
            curlFingers(k);
            if (k < 0.999) [ikR.L.up, ikR.L.fo, ikR.R.up, ikR.R.fo].forEach(function (b, i) { b.quaternion.copy(saved[i].slerp(b.quaternion.clone(), k)); b.updateMatrixWorld(true); });
          }
          var AX = new THREE.Vector3(1, 0, 0), qs = new THREE.Quaternion();
          var sitCfg = { thigh: -1.5, knee: 1.5, foot: -0.1, arm: 1.2, fore: -0.6, armAxis: [0, 0, 1], foreAxis: [0, 1, 0], armIn: 0.8, armInAxis: [0, 1, 0], foreIn: 0, foreInAxis: [0, 0, 1] };
          function turn(b, ang, ax) { if (b) { qs.setFromAxisAngle(ax ? new THREE.Vector3(ax[0], ax[1], ax[2]) : AX, ang); b.quaternion.multiply(qs); } }
          function applySit() {
            ['Left', 'Right'].forEach(function (h) {
              turn(sb[h + 'UpLeg'], sitCfg.thigh); turn(sb[h + 'Leg'], sitCfg.knee); turn(sb[h + 'Foot'], sitCfg.foot);
              var sg = h === 'Left' ? 1 : -1;
              turn(sb[h + 'Arm'], sg * sitCfg.arm, sitCfg.armAxis); if (sitCfg.armIn) turn(sb[h + 'Arm'], sg * sitCfg.armIn, sitCfg.armInAxis); if (sitCfg.foreIn) turn(sb[h + 'ForeArm'], sg * sitCfg.foreIn, sitCfg.foreInAxis); turn(sb[h + 'ForeArm'], sg * sitCfg.fore, sitCfg.foreAxis);
            });
          }
          var cur = 'idle';
          actions.idle.setEffectiveWeight(1);
          // ارتفاع الحوض الفعلي (بعد المقياس) ليُوضع الحوض على وسادة المقعد بدقة
          var hipsB = null; model.traverse(function (o) { if (/Hips$/.test(o.name) && o.isBone) hipsB = o; });
          var hipsH = 0;
          if (hipsB) { mixer.update(0); root.updateMatrixWorld(true); hipsH = hipsB.getWorldPosition(new THREE.Vector3()).y; }
          /* مقطع جلوس مسجّل (الروبوت) يُنزل الحوض نحو الأرض: نرفع المجسّم ليبقى الحوض على ارتفاع الوقوف فيستقر على المقعد */
          var baseY = model.position.y, hv0 = new THREE.Vector3(), hipsLocalY = 0;
          if (hipsB) { root.updateMatrixWorld(true); hipsLocalY = root.worldToLocal(hipsB.getWorldPosition(hv0)).y; }
          var handL = null, handR = null;
          model.traverse(function (o) {
            if (opts.hands ? o.name === opts.hands[0] : /LeftHand$/.test(o.name)) handL = o;
            if (opts.hands ? o.name === opts.hands[1] : /RightHand$/.test(o.name)) handR = o;
          });
          var carryB = [], cA = opts.carryArm;
          if (cA) model.traverse(function (o) { if (cA.bones.indexOf(o.name) >= 0) carryB.push(o); });
          var carryK = 0, qC = new THREE.Quaternion(), axC = cA ? new THREE.Vector3(cA.axis[0], cA.axis[1], cA.axis[2]) : null;
          var hv = new THREE.Vector3();

          function want(p) {
            var moving = p.moving && (p.speed || 0) > 0.6;
            if (p.sit) return actions.sit ? 'sit' : 'idle';
            if (p.held) return moving && actions.carry_jog ? 'carry_jog' : (actions.carry_idle ? 'carry_idle' : 'idle');
            if (!moving) return 'idle';
            if (p.sprint && actions.run) return 'run';
            return actions.jog ? 'jog' : 'idle';
          }

          var inst = {
            root: root, height: TARGET_H, sitCfg: sitCfg, carryCfg: cA || null, hipsHeight: hipsH, grow: 1,
            setOutfit: setOutfit, outfitParts: Object.keys(outfitU),
            /* تكبير الشخصية وهي تمشي (المقعد في الرافعة يبقى بالمقاس الأصلي): الخطوة أطول فتُبطّأ الحركة بالنسبة نفسها */
            setGrow: function (g) {
              g = Math.max(0.5, Math.min(2, +g || 1));
              inst.grow = g; inst.height = TARGET_H * g; root.scale.setScalar(sc * g);
            },
            holdPoint: function (out) {
              if (!handL || !handR) return null;
              if (!out) out = new THREE.Vector3();
              handL.getWorldPosition(out); handR.getWorldPosition(hv);
              out.add(hv).multiplyScalar(0.5);
              // الكفّان على جانبي الطرد: نعيد النقطة للخلف كي يقع مركز الطرد (الذي تدفعه اللعبة أماماً) بينهما
              if (cIK && cIK.holdBack && ikK > 0.5) { hv.set(0, 0, 1).applyQuaternion(root.getWorldQuaternion(iq3)); hv.y = 0; hv.normalize(); out.addScaledVector(hv, -cIK.holdBack); }
              return out;
            },
            /* موضع الكف اليمنى في العالم (لحمل أداة بيد واحدة مثل طفاية الحريق) */
            handPoint: function (out) {
              if (!handR) return null;
              if (!out) out = new THREE.Vector3();
              return handR.getWorldPosition(out);
            },
            pose: function (p) {
              var dt = Math.min(p.dt || 0.016, 0.05);
              var next = want(p);
              if (next !== cur && actions[next] === actions[cur]) cur = next;   // اسمان لمقطع واحد (الروبوت: jog و carry_jog)
              if (next !== cur) {
                var from = actions[cur], to = actions[next];
                to.reset(); to.setEffectiveWeight(1);
                // الدورة الجديدة تبدأ من نفس موضع القدم تقريباً لتفادي التعثر عند الانتقال جري↔هرولة
                if (from && nat[cur] && nat[next]) to.time = (from.time / from.getClip().duration) * to.getClip().duration;
                to.crossFadeFrom(from, FADE, true);
                cur = next;
              }
              var a = actions[cur];
              var nv = nat[cur] ? nat[cur] * inst.grow : 0;
              a.setEffectiveTimeScale(nv ? Math.max(0.55, Math.min(1.6, (p.speed || nv) / nv)) : 1);
              mixer.update(dt);
              if (p.sit && !actions.sit) applySit();
              if (actions.sit && hipsB) {
                model.position.y = baseY;
                if (cur === 'sit') { root.updateMatrixWorld(true); model.position.y += hipsLocalY - root.worldToLocal(hipsB.getWorldPosition(hv0)).y; }
              }
              // حمل بلا مقطع مسجّل: نرفع الذراعين أمام الجسم تدريجياً فوق حركة المشي
              if (cIK) {
                ikK += ((p.held && !p.sit ? 1 : 0) - ikK) * Math.min(1, dt * 10);
                applyCarryIK(ikK);
                /* الجلوس في الرافعة (opts.sitIK): الكفّان على المقود بـ IK بدل زوايا sitCfg الثابتة، التي تفرد ذراعي
                   مجسّم Meshy (لاعب كرة القدم) إلى الجانبين «كأنه يطير» لأن محاور عظامه تختلف عن Mixamo */
                if (p.sit && opts.sitIK) {
                  ikSetup();
                  if (ikR) applyCarryIK(1, { y: ikR.sy - opts.sitIK.drop * ikR.len, f: opts.sitIK.fwd * ikR.len, hw: opts.sitIK.half });
                }
              }
              if (carryB.length) {
                carryK += ((p.held && !p.sit && !(cA.idleOnly && cur === 'carry_jog') ? 1 : 0) - carryK) * Math.min(1, dt * 10);
                if (carryK > 0.001) carryB.forEach(function (b) { qC.setFromAxisAngle(axC.set(cA.axis[0], cA.axis[1], cA.axis[2]).normalize(), cA.ang * carryK * (cA.mirror && b.name === cA.bones[1] ? -1 : 1)); b.quaternion.premultiply(qC); });   // mirror: الذراع اليمنى بعكس الإشارة (هيكل Mixamo متناظر)
              }
            }
          };
          resolve(inst);
        } catch (e) { reject(e); }
      }, onProgress, reject);
    });
  }

  /* ===== المفتش (Mixamo): نفس مجسّم المفتش بعد ترقيمه آلياً + حركات مسجّلة =====
     الملف game/models/inspector-mx.glb: walk · idle · look_down · thumbs · head_no.
     واجهة pose({dt, mode, moving}) نفسها التي تستعملها اللعبة مع المفتش القديم. */
  var INSP_ARM_K = 0;   // المجسّم الحالي يحمل أوزاناً صحيحة للذراعين فلا حاجة لإمالتهما؛ تبقى القيمة للتجارب (window.__armk)
  var INSP_H = 3.15;   // ارتفاع المفتش المحلي؛ مجموعة المفتش في اللعبة بمقياس 1.08 فتصير قامته ≈ 3.40 (أطول قليلاً من العامل)
  var INSP_CLIP = { walk: 'walk', idle: 'idle', inspect: 'look_down', verdict_pause: 'head_no', cao_inspect: 'idle', cao_approved: 'thumbs', cao_rejected: 'head_no',
    // ردود متنوعة على أسئلة المفتش: إيماءة رأس، أو تدوين ملاحظة
    cao_nod: 'idle', cao_note: 'look_down' };
  /* ===== طبقة ترميم المفتش (قابلة للعكس: ملف GLB الأصلي لا يُمس) =====
     خامة المجسّم صورة أمامية واحدة + ألوان مسطّحة للخلف، فكان الظهر ومؤخرة الرأس ممسوحين وبحواف مسنّنة.
     inspector-resto.jpg لوحتان بنفس إطار الإسقاط: [يسار] الواجهة الأصلية بعد إزالة هالة الخلفية،
     [يمين] ظهر مُعاد بناؤه من نسيج القطعة نفسها (كمّة، شعر قصير، رقبة، ياقة، فست بشريطيه العاكسين، ثوب).
     في المُظلّل نُسقط اللوحتين على وضع الربط (bind pose) ونمزج بينهما حسب اتجاه السطح فتختفي الحواف المسنّنة.
     الذراعان والقدمان خارج نطاق الترميم وتبقى خامتهما الأصلية. */
  var RESTO_GLSL = [
    '#ifdef USE_MAP',
    '  vec4 texelColor = mapTexelToLinear( texture2D( map, vUv ) );',
    '  float rCore = max( 1.0 - smoothstep( 0.98, 1.06, vRP.y ), 1.0 - smoothstep( 0.28, 0.32, abs( vRP.x ) ) );',
    '  rCore *= smoothstep( 0.13, 0.17, vRP.y ) * restoOn;',
    '  vec2 rUV = vec2( clamp( ( 0.576440943 * vRP.x + 0.47269741 ) * 992.0, 0.5, 929.5 ) / 1860.0, 0.49804966 * vRP.y + 0.01822525 );',
    // الرقع الرفيعة المرئية من حافتها تختار mipmap خشناً جداً (متوسط رمادي)؛ نقيّد التدرّج بستة تكسلات للبكسل
    '#if __VERSION__ >= 300',
    '  vec2 rGx = dFdx( rUV ), rGy = dFdy( rUV );',
    '  rGx *= min( 1.0, 0.0052 / max( length( rGx ), 1e-7 ) ); rGy *= min( 1.0, 0.0052 / max( length( rGy ), 1e-7 ) );',
    '  vec4 rF = mapTexelToLinear( textureGrad( restoMap, rUV, rGx, rGy ) );',
    '  vec4 rB = mapTexelToLinear( textureGrad( restoMap, rUV + vec2( 0.5, 0.0 ), rGx, rGy ) );',
    '#else',
    '  vec4 rF = mapTexelToLinear( texture2D( restoMap, rUV ) );',
    '  vec4 rB = mapTexelToLinear( texture2D( restoMap, rUV + vec2( 0.5, 0.0 ) ) );',
    '#endif',
    // أمام/خلف حسب موضع النقطة من محور الجسم (مركز العمق ≈ 0، و−0.02 عند الرأس): حواف الشقوق المائلة لا تلتقط لون الظهر
    '  float wF = smoothstep( -0.06, 0.06, vRP.z + 0.02 * smoothstep( 1.3, 1.45, vRP.y ) );',
    // الوجه الداخلي (المرئي عبر شق) يأخذ لون الجهة التي تنظر منها الكاميرا فيذوب في محيطه
    '  if ( ! gl_FrontFacing ) wF = restoCam;',
    '  texelColor = mix( texelColor, mix( rB, rF, wF ), rCore );',
    '  diffuseColor *= texelColor;',
    '#endif'
  ].join('\n');
  /* shellOff > 0: نسخة «بطانة» منكمشة للداخل على طول الأعمدة بنفس الخامة والإسقاط (vRP من الموضع الأصلي)،
     تُرى عبر الشقوق بين رقع المجسّم فتملؤها بلون المنطقة نفسها بدل ظلام داخل الرأس */
  function restoreMaterial(sm, uniforms, shellOff) {
    sm.onBeforeCompile = function (sh) {
      sh.uniforms.restoMap = uniforms.restoMap; sh.uniforms.restoOn = uniforms.restoOn; sh.uniforms.restoCam = uniforms.restoCam;
      sh.vertexShader = 'varying vec3 vRP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vRP = position;' + (shellOff ? '\n  transformed -= normalize( objectNormal ) * ' + shellOff.toFixed(5) + ';' : ''));
      sh.fragmentShader = 'uniform sampler2D restoMap;\nuniform float restoOn;\nuniform float restoCam;\nvarying vec3 vRP;\n' + sh.fragmentShader.replace('#include <map_fragment>', RESTO_GLSL);
    };
    sm.customProgramCacheKey = function () { return shellOff ? 'inspector-resto-shell' : 'inspector-resto'; };
  }
  /* جانبا الجذع تحت الإبط كانا مربوطين بعظمة الذراع (حتى 90%)، فحين تنزل الذراعان من وضع الربط المفتوح
     يُسحب الفيست للداخل ويبدو مشدوداً. ننقل وزن الذراع لتلك النقاط إلى عظمة الصدر Spine2 بتدرّج ناعم عند حدّ الجذع.
     الإحداثيات بوحدات المجسّم الأصلي (قامته 1.9): الجذع حتى |x|≈0.21، والإبط عند y≈1.36. */
  var PIT = { y0: 0.98, y1: 1.36, x0: 0.17, x1: 0.245 };
  function fixArmpits(o) {
    var g = o.geometry, P = g.attributes.position, J = g.attributes.skinIndex, W = g.attributes.skinWeight;
    if (!P || !J || !W || !o.skeleton) return;
    var idx = function (n) { for (var i = 0; i < o.skeleton.bones.length; i++) if (o.skeleton.bones[i].name === n) return i; return -1; };
    var arms = [idx('mixamorigLeftArm'), idx('mixamorigRightArm')], spine = idx('mixamorigSpine2');
    if (spine < 0 || arms[0] < 0) return;
    var GET = ['getX', 'getY', 'getZ', 'getW'], SET = ['setX', 'setY', 'setZ', 'setW'];   // r128 بلا getComponent
    var gc = function (A, v, k) { return A[GET[k]](v); }, sc = function (A, v, k, x) { A[SET[k]](v, x); };
    var ss = function (a, b, x) { var t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    for (var v = 0; v < P.count; v++) {
      var y = P.getY(v); if (y < PIT.y0 || y > PIT.y1) continue;
      // كلما كانت النقطة أقرب إلى مركز الجذع وأبعد عن الإبط، انتقل وزن الذراع كله إلى الصدر
      var keep = Math.max(ss(PIT.x0, PIT.x1, Math.abs(P.getX(v))), ss(PIT.y1 - 0.06, PIT.y1, y));
      if (keep >= 0.999) continue;
      var moved = 0, sIdx = -1;
      for (var k = 0; k < 4; k++) {
        var j = gc(J, v, k), w = gc(W, v, k);
        if (j === spine && w > 0) sIdx = k;
        if ((j === arms[0] || j === arms[1]) && w > 0) { moved += w * (1 - keep); sc(W, v, k, w * keep); }
      }
      if (moved <= 0) continue;
      if (sIdx < 0) { var lo = 0; for (k = 1; k < 4; k++) if (gc(W, v, k) < gc(W, v, lo)) lo = k; sIdx = lo; moved += gc(W, v, lo); sc(J, v, lo, spine); sc(W, v, lo, 0); }
      sc(W, v, sIdx, gc(W, v, sIdx) + moved);
    }
    J.needsUpdate = true; W.needsUpdate = true;
  }
  var INSP_SHELL = 0.006;   // عمق البطانة بوحدات المجسّم الأصلي (قامته 1.9) ≈ 1 سم في اللعبة
  function loadResto(url) {
    return new Promise(function (resolve) {
      new THREE.TextureLoader().load(url, function (t) {
        t.flipY = false; t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
        resolve(t);
      }, undefined, function () { resolve(null); });   // إن تعذّر التحميل يبقى المجسّم بخامته الأصلية
    });
  }

  /* opts (اختياري) لمجسّم مفتش نظيف مُرقَّم مسبقاً (مثل inspector-omani.glb من Meshy):
     clean: true  → يُبقي مواد PBR الأصلية (لون + تضاريس + خشونة) ويتخطى طبقة الترميم والبطانة وتصحيح الإبط
                    لأنها مضبوطة على إسقاط وأبعاد المجسّم القديم فقط.
     clips: { 'اسم المقطع في الملف': 'الاسم الذي تطلبه اللعبة' } مثل { Walking: 'walk', Idle: 'idle' }.
     walkTs: سرعة تشغيل حركة المشي حين لا تمرّر اللعبة السرعة (المشي في المجسّم الجديد أسرع بطبيعته).
     modes: { وضع اللعبة: اسم المقطع } يستبدل اختيارات INSP_CLIP لهذا المجسّم فقط، مثل { cao_inspect: 'listen' }. */
  function createInspector(opts) {
    opts = opts || {};
    var CLEAN = !!opts.clean;
    var CLIPS = Object.assign({}, INSP_CLIP, opts.modes || {});
    var S = { mixer: null, actions: {}, cur: null, loaded: false, root: null, armL: null, armR: null, foreL: null, foreR: null, head: null };
    var vA = new THREE.Vector3(), vB = new THREE.Vector3(), vD = new THREE.Vector3(), vT = new THREE.Vector3(), vDown = new THREE.Vector3(0, -1, 0), qW = new THREE.Quaternion(), qA = new THREE.Quaternion(), qP = new THREE.Quaternion();
    function load(url) {
      var restoP = CLEAN ? Promise.resolve(null) : loadResto(url.replace(/[^/]*$/, 'inspector-resto.jpg'));
      return new Promise(function (resolve, reject) {
        if (!THREE.GLTFLoader) return reject(new Error('GLTFLoader missing'));
        new THREE.GLTFLoader().load(url, function (gltf) {
          restoP.then(function (restoTex) {
          try {
            var model = gltf.scene;
            var RU = { restoMap: { value: restoTex }, restoOn: { value: restoTex ? 1 : 0 }, restoCam: { value: 1 } };
            var camL = new THREE.Vector3();
            // جهة الكاميرا في فضاء المجسّم: 1 أمامه، 0 خلفه (تُحدَّث قبل كل رسم)
            function camSide(r, sc, cam) { camL.setFromMatrixPosition(cam.matrixWorld); this.worldToLocal(camL); camL.y -= 1.0; RU.restoCam.value = THREE.MathUtils.smoothstep(camL.z / Math.max(camL.length(), 1e-4), -0.25, 0.25); }
            S.resto = RU;
            var shellOf = [];
            if (CLEAN) model.traverse(function (o) {
              if (!o.isMesh && !o.isSkinnedMesh) return;
              o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
              [].concat(o.material).forEach(function (m) {
                if (m.map) m.map.anisotropy = 4;
                if ('metalness' in m) m.metalness = 0;   // قماش وجلد: لا لمعان معدني دون خريطة بيئة
                m.needsUpdate = true;
              });
            });
            if (!CLEAN) model.traverse(function (o) {
              if (o.isMesh || o.isSkinnedMesh) {
                o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
                var m = [].concat(o.material)[0];
                if (m && m.map) { m.map.anisotropy = 4; m.map.needsUpdate = true; }
                var sm = new THREE.MeshStandardMaterial({ map: m && m.map || null, color: 0xffffff, roughness: 0.72, metalness: 0.02, skinning: !!o.isSkinnedMesh });   // r128 يحتاج skinning:true وإلا يبقى الجسم ثابتاً
                if (sm.map) sm.map.encoding = THREE.sRGBEncoding;
                // الشبكة المصدر (بعد تخفيضها) فيها شقوق دقيقة بين الرقع؛ إظهار الوجه الداخلي وتلوينه بلون الموضع نفسه يملؤها بصرياً
                if (sm.map && restoTex) { restoreMaterial(sm, RU); sm.side = THREE.DoubleSide; o.onBeforeRender = camSide; }
                o.material = sm;
                if (o.isSkinnedMesh) shellOf.push(o);
              }
            });
            shellOf.forEach(fixArmpits);
            // البطانة: لكل شبكة مُهيكلة نسخة تشاركها الهندسة والهيكل العظمي نفسيهما فتتحرك معها تماماً
            shellOf.forEach(function (o) {
              var sm2 = o.material.clone(); sm2.side = THREE.FrontSide;
              if (sm2.map && restoTex) restoreMaterial(sm2, RU, INSP_SHELL);
              else { sm2.onBeforeCompile = function (sh) { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed -= normalize( objectNormal ) * ' + INSP_SHELL.toFixed(5) + ';'); }; sm2.customProgramCacheKey = function () { return 'inspector-shell'; }; }
              var sh = new THREE.SkinnedMesh(o.geometry, sm2);
              sh.name = (o.name || 'mesh') + '-shell'; sh.frustumCulled = false; sh.castShadow = false; sh.receiveShadow = true;
              sh.position.copy(o.position); sh.quaternion.copy(o.quaternion); sh.scale.copy(o.scale);
              sh.bindMode = o.bindMode; sh.bind(o.skeleton, o.bindMatrix);
              if (sm2.map && restoTex) sh.onBeforeRender = o.onBeforeRender;
              o.parent.add(sh);
            });
            model.updateMatrixWorld(true);
            var box = new THREE.Box3().setFromObject(model);
            var h = Math.max(0.1, box.max.y - box.min.y), sc = INSP_H / h;
            model.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
            var root = new THREE.Group();
            root.scale.setScalar(sc);
            root.add(model);
            root.updateMatrixWorld(true);
            var mixer = new THREE.AnimationMixer(model);
            (gltf.animations || []).forEach(function (clip) {
              clip.tracks.forEach(function (t) {
                if (/Hips\.position$/.test(t.name)) { var v = t.values, x0 = v[0], z0 = v[2]; for (var i = 0; i < v.length; i += 3) { v[i] = x0; v[i + 2] = z0; } }
                // الوقفة (Idle_3): نثبّت دوران الحوض كي لا يتمايل الجسم كله، فتبقى الحركة في النفس والرأس فقط
                if (opts.stiffIdle && clip.name === 'Idle_3' && /Hips\.quaternion$/.test(t.name)) { var q = t.values; for (var j = 4; j < q.length; j += 4) { q[j] = q[0]; q[j + 1] = q[1]; q[j + 2] = q[2]; q[j + 3] = q[3]; } }
              });
              var a = mixer.clipAction(clip);
              a.enabled = true; a.setEffectiveWeight(0); a.play();
              S.actions[(opts.clips && opts.clips[clip.name]) || clip.name] = a;
            });
            if (!S.actions.idle) throw new Error(url + ': idle clip missing');
            S.mixer = mixer; S.cur = 'idle'; S.actions.idle.setEffectiveWeight(1);
            model.traverse(function (o) { if (o.name === 'mixamorigHead') S.head = o; if (o.name === 'mixamorigNeck') S.neck = o; if (o.name === 'mixamorigSpine') S.sp0 = o; if (o.name === 'mixamorigSpine1') S.sp1 = o; if (o.name === 'mixamorigSpine2') S.sp2 = o; if (o.name === 'mixamorigLeftArm') S.armL = o; if (o.name === 'mixamorigRightArm') S.armR = o; if (o.name === 'mixamorigLeftForeArm') S.foreL = o; if (o.name === 'mixamorigRightForeArm') S.foreR = o; });
            S.root = root; S.loaded = true;
            resolve(root);
          } catch (e) { reject(e); }
          });
        }, undefined, reject);
      });
    }
    function pose(p) {
      if (!S.loaded) return;
      var dt = Math.min(p.dt || 0.016, 0.05);
      var mode = p.mode || (p.moving ? 'walk' : 'idle');
      var next = CLIPS[mode] || 'idle';
      if (!S.actions[next]) next = 'idle';
      if (next !== S.cur) {
        var from = S.actions[S.cur], to = S.actions[next];
        to.reset(); to.setEffectiveWeight(1); to.crossFadeFrom(from, 0.25, true);
        S.cur = next;
      }
      S.actions[S.cur].setEffectiveTimeScale(S.cur === 'walk' ? (p.speed ? p.speed / (opts.walkNat || 2.5) : (opts.walkTs || 1.4)) : (p.ts || 1));
      S.mixer.update(dt);
      // طبقة إيماءة فوق الحركة المسجّلة: هزّ الرأس موافقةً (nod) أو رفضاً (shake)، تخفت تدريجياً
      if (S.head && (p.nod || p.shake)) {
        var tt = p.timer || 0, env = Math.max(0, 1 - tt / 1.6);
        if (p.nod) S.head.rotation.x += Math.sin(tt * 13) * 0.28 * env;
        if (p.shake) S.head.rotation.y += Math.sin(tt * 15) * 0.32 * env;
      }
      // الجذع منتصب كالجندي: نعدّل ميل كل فقرة نحو الأمام حتى يستقيم العمود الفقري والعنق (بلا انحناء من الوسط)
      if (opts.uprightK && S.sp0 && S.sp1 && S.sp2 && S.neck && S.head && S.cur !== 'look_down' && S.cur !== 'run') uprighten(opts.uprightK);
      // المجسّم رُقّم بوضع A (ذراعان مفتوحتان قليلاً) فتبقى الذراعان بعيدتين عن الجسم: نُميل كل ذراع نحو الأسفل
      // في الفضاء العالمي (مستقلاً عن محاور العظام) بمقدار يتناسب مع الحركة الحالية.
      var k = window.__armk !== undefined ? window.__armk : (S.cur === 'walk' || S.cur === 'idle' || S.cur === 'head_no' ? INSP_ARM_K : INSP_ARM_K * 0.45);
      if (S.armL && k) { S.root.updateMatrixWorld(true); lowerArm(S.armL, S.foreL, k); lowerArm(S.armR, S.foreR, k); }
    }
    var uA = new THREE.Vector3(), uB = new THREE.Vector3(), uX = new THREE.Vector3(1, 0, 0), uQr = new THREE.Quaternion(), uQ = new THREE.Quaternion(), uQa = new THREE.Quaternion(), uQp = new THREE.Quaternion();
    function uprighten(k) {
      S.root.updateMatrixWorld(true);
      S.root.getWorldQuaternion(uQr);
      var inv = uQr.clone().invert(); uX.set(1, 0, 0).applyQuaternion(uQr);
      [[S.sp0, S.sp1, 0.02], [S.sp1, S.sp2, 0.02], [S.sp2, S.neck, 0.0], [S.neck, S.head, 0.12]].forEach(function (e) {
        var b = e[0], c = e[1];
        b.getWorldPosition(uA); c.getWorldPosition(uB);
        uB.sub(uA).applyQuaternion(inv);
        var ang = Math.atan2(uB.z, uB.y), delta = (e[2] - ang) * k;
        if (!isFinite(delta) || Math.abs(delta) < 1e-4) return;
        uQ.setFromAxisAngle(uX, delta);
        b.getWorldQuaternion(uQa); uQa.premultiply(uQ);
        b.parent.getWorldQuaternion(uQp);
        b.quaternion.copy(uQp.invert().multiply(uQa));
        b.updateMatrixWorld(true);
      });
    }
    function lowerArm(arm, fore, k) {
      arm.getWorldPosition(vA); fore.getWorldPosition(vB);
      vD.subVectors(vB, vA); if (vD.lengthSq() < 1e-8) return; vD.normalize();
      vT.copy(vD).lerp(vDown, k).normalize();
      qW.setFromUnitVectors(vD, vT);
      arm.getWorldQuaternion(qA);
      arm.parent.getWorldQuaternion(qP);
      arm.quaternion.copy(qP.invert().multiply(qW).multiply(qA));
      arm.updateMatrixWorld(true);
    }
    return { load: load, pose: pose, state: S };
  }

  window.MixamoWorker = { load: load, height: TARGET_H };
  window.MixamoInspector = { create: createInspector };
})();
