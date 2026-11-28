/* يربط فك ضغط Draco بكل GLTFLoader في الصفحة تلقائياً.
   نماذج GLB مضغوطة بـ Draco (KHR_draco_mesh_compression) فتُفك إلى نفس المواضع الأصلية بأرقام عادية،
   فلا يتغير شيء على كود الهياكل العظمية الذي يقرأ مواضع الرؤوس. */
(function () {
  "use strict";
  if (!window.THREE || !THREE.GLTFLoader || !THREE.DRACOLoader) return;
  var here = (document.currentScript && document.currentScript.src) || location.href;
  var draco = new THREE.DRACOLoader();
  draco.setDecoderPath(new URL("draco/", here).href);
  var Base = THREE.GLTFLoader;
  function GLTFLoaderDraco(manager) {
    var l = new Base(manager);
    l.setDRACOLoader(draco);
    return l;
  }
  GLTFLoaderDraco.prototype = Base.prototype;
  THREE.GLTFLoader = GLTFLoaderDraco;
})();
