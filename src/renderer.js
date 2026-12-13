(() => {
  "use strict";
  const Guest = window.Guest;
const THREE = window.THREE;
const { PALETTE } = Guest;

function createRenderer(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.setAttribute("aria-label", "可自由探索的三维草地");
  container.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PALETTE.sky);
  scene.fog = new THREE.Fog(PALETTE.sky, 45, 110);
  scene.add(new THREE.HemisphereLight("#fffae8", "#91a47d", 2.35));

  const sun = new THREE.DirectionalLight("#fff0cd", 3);
  sun.position.set(-9, 16, 9);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -23,
    right: 23,
    top: 23,
    bottom: -23,
    near: 1,
    far: 65,
  });
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = 0.045;
  sun.shadow.bias = -0.00015;
  sun.shadow.radius = 3;
  scene.add(sun);

  const fill = new THREE.DirectionalLight("#e5f1ff", 0.65);
  fill.position.set(8, 8, -12);
  scene.add(fill);

  return {
    renderer,
    scene,
    resize(width, height) {
      const budget = Math.sqrt(2100000 / Math.max(1,width*height));
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1,1.25,Math.max(0.75,budget)));
      renderer.setSize(width, height, false);
      renderer.shadowMap.needsUpdate=true;
    },
  };
}

Object.assign(Guest, { createRenderer });
})();
