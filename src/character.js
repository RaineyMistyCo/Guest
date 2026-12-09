(() => {
  "use strict";
  const Guest = window.Guest;
const THREE = window.THREE;
const { PALETTE: P, WORLD, clay, ellipsoid, contactShadow, batchMeshes } = Guest;

function createCharacter(scene) {
  const root = new THREE.Group();
  root.name = "resident";
  root.position.y = WORLD.groundY;
  scene.add(root);
  const shadow = contactShadow(root, 0.68, 0.24);
  const rig = new THREE.Group();
  root.add(rig);
  const skin = clay(P.skin, 0.74),
    hair = clay(P.hair),
    shirt = clay(P.shirt),
    shorts = clay(P.shorts),
    shoes = clay(P.shoe);
  // The model faces +Z. Every limb rotates around an anatomical joint.
  const hips = new THREE.Group();
  hips.position.y = 0.49;
  rig.add(hips);
  ellipsoid(hips, shorts, [0, 0.06, 0], [0.29, 0.19, 0.23]);
  const torso = new THREE.Group();
  torso.position.y = 0.68;
  rig.add(torso);
  ellipsoid(torso, shirt, [0, 0.14, 0], [0.33, 0.37, 0.24]);
  ellipsoid(torso, clay("#ecbb84"), [0, 0.37, 0.182], [0.15, 0.06, 0.085]);
  // A tiny cream pocket and stitched collar give the otherwise simple form a finish.
  const pocket = ellipsoid(
    torso,
    clay("#edb17c"),
    [-0.13, 0.13, 0.215],
    [0.071, 0.077, 0.022],
  );
  pocket.rotation.z = 0.06;
  const head = new THREE.Group();
  head.position.y = 1.32;
  rig.add(head);
  ellipsoid(head, skin, [0, 0, 0], [0.445, 0.43, 0.39]);
  ellipsoid(head, skin, [-0.436, -0.015, 0], [0.08, 0.115, 0.085]);
  ellipsoid(head, skin, [0.436, -0.015, 0], [0.08, 0.115, 0.085]);
  ellipsoid(head, hair, [0, 0.18, -0.055], [0.455, 0.315, 0.375]);
  // Separate soft locks avoid flat hair silhouettes and keep the face readable.
  [
    [-0.26, 0.27, 0.24, 0.2, 0.15, 0.15],
    [-0.07, 0.3, 0.29, 0.21, 0.145, 0.12],
    [0.14, 0.29, 0.27, 0.2, 0.15, 0.15],
    [0.33, 0.17, 0.18, 0.12, 0.2, 0.17],
  ].forEach((b) => {
    const lock = ellipsoid(head, hair, b.slice(0, 3), b.slice(3));
    lock.rotation.z = -0.25;
  });
  const eyeMaterial = clay("#3a302b", 0.5);
  [-1, 1].forEach((side) => {
    ellipsoid(
      head,
      eyeMaterial,
      [side * 0.165, 0.012, 0.363],
      [0.035, 0.049, 0.021],
    );
    ellipsoid(
      head,
      clay("#fff6df"),
      [side * 0.165 - 0.009, 0.03, 0.381],
      [0.01, 0.013, 0.006],
      "smallSphere",
    );
    ellipsoid(
      head,
      clay("#df9f87"),
      [side * 0.275, -0.082, 0.316],
      [0.064, 0.035, 0.016],
    );
    const brow = ellipsoid(
      head,
      hair,
      [side * 0.16, 0.116, 0.352],
      [0.057, 0.016, 0.016],
    );
    brow.rotation.z = side * -0.08;
  });
  ellipsoid(head, skin, [0, -0.06, 0.386], [0.052, 0.045, 0.045]);
  const smileCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.055, -0.13, 0.372),
    new THREE.Vector3(0, -0.172, 0.387),
    new THREE.Vector3(0.055, -0.13, 0.372),
  );
  const smile = new THREE.Mesh(
    new THREE.TubeGeometry(smileCurve, 10, 0.009, 5, false),
    clay("#9b6550"),
  );
  head.add(smile);

  const arms = [],
    legs = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.325, 0.92, 0);
    arm.rotation.z = side * 0.12;
    rig.add(arm);
    ellipsoid(arm, shirt, [side * 0.015, -0.065, 0], [0.125, 0.16, 0.135]);
    ellipsoid(arm, skin, [side * 0.035, -0.24, 0.01], [0.09, 0.19, 0.095]);
    ellipsoid(arm, skin, [side * 0.035, -0.37, 0.015], [0.105, 0.115, 0.1]);
    arms.push(arm);
    const leg = new THREE.Group();
    leg.position.set(side * 0.145, 0.49, 0);
    rig.add(leg);
    ellipsoid(leg, shorts, [0, -0.035, 0], [0.135, 0.15, 0.15]);
    ellipsoid(leg, skin, [0, -0.21, 0], [0.092, 0.15, 0.09]);
    ellipsoid(leg, clay("#f5eed7"), [0, -0.295, 0.01], [0.1, 0.08, 0.1]);
    ellipsoid(leg, shoes, [0, -0.355, 0.045], [0.133, 0.095, 0.19]);
    ellipsoid(leg, clay("#d2c6a8"), [0, -0.412, 0.045], [0.134, 0.034, 0.18]);
    legs.push(leg);
  }
  let phase = 0,
    gait = 0;
  // Batch within each joint only: animation pivots and future outfits stay intact.
  const joints = [];
  rig.traverse((object) => {
    if (object.isGroup) joints.push(object);
  });
  joints.forEach((joint) => batchMeshes(joint));
  return {
    root,
    update(dt, time, speed, reducedMotion) {
      const moving = speed > 0.04;
      const target = moving ? Math.min(speed / 2.15, 1) : 0;
      gait = THREE.MathUtils.damp(gait, target, 12, dt);
      const runBlend = THREE.MathUtils.smoothstep(speed, 2.25, 3.9);
      phase += dt * (7.8 + runBlend * 4.5) * Math.min(speed / 2.15, 1.3);
      const stride = Math.sin(phase) * gait;
      legs[0].rotation.x = stride * (0.56 + runBlend * 0.27);
      legs[1].rotation.x = -stride * (0.56 + runBlend * 0.27);
      arms[0].rotation.x = -stride * (0.42 + runBlend * 0.32);
      arms[1].rotation.x = stride * (0.42 + runBlend * 0.32);
      arms[0].rotation.z = -0.1 - runBlend * 0.08;
      arms[1].rotation.z = 0.1 + runBlend * 0.08;
      const bounce =
        Math.abs(Math.sin(phase)) * (0.035 + runBlend * 0.05) * gait;
      rig.position.y =
        bounce +
        (reducedMotion ? 0 : Math.sin(time * 2.4) * 0.009 * (1 - gait));
      rig.rotation.x = THREE.MathUtils.damp(
        rig.rotation.x,
        runBlend * 0.13,
        10,
        dt,
      );
      torso.rotation.z = stride * 0.025;
      hips.rotation.y = -stride * 0.04;
      head.rotation.z = reducedMotion ? 0 : -stride * 0.025;
      head.rotation.x = THREE.MathUtils.damp(
        head.rotation.x,
        -runBlend * 0.09,
        8,
        dt,
      );
      shadow.scale.setScalar(1 - bounce * 0.9);
    },
  };
}

Object.assign(Guest, { createCharacter });
})();
