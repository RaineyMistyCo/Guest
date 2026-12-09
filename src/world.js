(() => {
  "use strict";
  const Guest = window.Guest;
const THREE = window.THREE;
const { WORLD, PALETTE: P, seededRandom, clay, ellipsoid, contactShadow, shapes, batchMeshes } = Guest;

function createWorld(scene) {
  const root = new THREE.Group();
  root.name = "initial-grassland";
  scene.add(root);
  const random = seededRandom(WORLD.seed);
  const obstacles = [];
  const foliage = [];
  const surface = createLawn();
  root.add(surface);

  // A quiet stage beyond the lawn makes its rounded, tangible edge readable.
  const stage = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), clay(P.sky));
  stage.rotation.x = -Math.PI / 2;
  stage.position.y = -0.95;
  stage.receiveShadow = true;
  root.add(stage);

  function tree(x, z, scale = 1) {
    const group = new THREE.Group();
    group.position.set(x, WORLD.groundY, z);
    group.scale.setScalar(scale);
    root.add(group);
    contactShadow(group, 1.65, 0.17);
    ellipsoid(
      group,
      clay(P.trunk),
      [0, 0.88, 0],
      [0.22, 1.03, 0.23],
      "capsule",
    );
    const branch = ellipsoid(
      group,
      clay(P.trunk),
      [0.29, 1.65, 0],
      [0.11, 0.45, 0.12],
      "capsule",
    );
    branch.rotation.z = -0.65;
    const crown = new THREE.Group();
    crown.position.y = 2.3;
    group.add(crown);
    crown.userData.animated = true;
    const blobs = [
      [0, 0.22, 0, 1.13, 1.16, 1.02],
      [-0.72, -0.13, 0.08, 0.79, 0.81, 0.8],
      [0.72, -0.05, 0.05, 0.86, 0.87, 0.82],
      [-0.2, 0.62, -0.3, 0.9, 0.95, 0.82],
      [0.05, -0.25, 0.56, 0.9, 0.72, 0.73],
    ];
    blobs.forEach((b, i) =>
      ellipsoid(
        crown,
        clay(i === 3 ? P.foliageLight : P.foliage),
        b.slice(0, 3),
        b.slice(3),
      ),
    );
    batchMeshes(crown);
    foliage.push({ object: crown, phase: random() * 6.28, base: 0 });
    obstacles.push({ x, z, radius: 0.39 * scale });
  }
  tree(-6.5, -5.1, 1.02);
  tree(7.1, -6.4, 0.91);
  tree(-10.5, -4.6, 0.72);

  const bushes = [
    [-8.1, -6.1, 1.1],
    [8.8, -5.1, 0.85],
    [10.5, 1.8, 0.8],
    [-8.4, 5.4, 0.75],
    [-4.8, -10.8, 0.8],
    [4.2, -11.4, 0.7],
  ];
  bushes.forEach(([x, z, s]) => {
    const group = new THREE.Group();
    group.position.set(x, WORLD.groundY, z);
    root.add(group);
    group.scale.setScalar(s);
    contactShadow(group, 1.2, 0.14);
    ellipsoid(group, clay(P.foliage), [0, 0.4, 0], [0.75, 0.55, 0.62]);
    ellipsoid(
      group,
      clay(P.foliageLight),
      [-0.5, 0.28, 0.05],
      [0.47, 0.37, 0.48],
    );
    ellipsoid(group, clay("#8bb46b"), [0.48, 0.32, 0.08], [0.49, 0.43, 0.49]);
    obstacles.push({ x, z, radius: 0.65 * s });
  });
  [
    [5.7, 4.8, 0.46],
    [-5.8, 7.8, 0.4],
    [9.3, -2, 0.55],
    [-9, -4.8, 0.32],
  ].forEach(([x, z, s]) => {
    const rock = ellipsoid(
      root,
      clay("#c6c8ac"),
      [x, WORLD.groundY + s * 0.42, z],
      [s, s * 0.66, s * 0.8],
    );
    rock.rotation.set(0.1, 0.7, -0.13);
    obstacles.push({ x, z, radius: s * 0.86 });
    ellipsoid(
      root,
      clay("#d5d3b8"),
      [x + s * 0.85, WORLD.groundY + 0.11, z + 0.28],
      [0.19, 0.15, 0.17],
      "smallSphere",
    );
  });

  addGrass(root, random);
  addFlowers(root, random);
  addClover(root, random);
  batchMeshes(root, true);
  // Tiny wind-borne seeds are geometry, not external particle textures.
  const seeds = new THREE.InstancedMesh(
    shapes.smallSphere,
    new THREE.MeshBasicMaterial({
      color: "#fff7d8",
      transparent: true,
      opacity: 0.58,
    }),
    18,
  );
  seeds.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  root.add(seeds);
  const seedPositions = Array.from({ length: 18 }, () => ({
    x: (random() - 0.5) * 23,
    z: (random() - 0.5) * 23,
    y: 0.7 + random() * 2.3,
    phase: random() * 6.28,
  }));
  const dummy = new THREE.Object3D();
  return {
    root,
    obstacles,
    update(time, reducedMotion) {
      const windTime = reducedMotion ? 0 : time;
      for (const f of foliage)
        f.object.rotation.z = reducedMotion
          ? 0
          : Math.sin(windTime * 0.65 + f.phase) * 0.014;
      seedPositions.forEach((p, i) => {
        dummy.position.set(
          p.x + Math.sin(windTime * 0.14 + p.phase) * 0.8,
          p.y + Math.sin(windTime * 0.5 + p.phase) * 0.25,
          p.z + Math.cos(windTime * 0.16 + p.phase) * 0.6,
        );
        dummy.scale.set(0.022, 0.032, 0.022);
        dummy.updateMatrix();
        seeds.setMatrixAt(i, dummy.matrix);
      });
      seeds.instanceMatrix.needsUpdate = true;
    },
  };
}

function createLawn() {
  const group = new THREE.Group();
  const radius = WORLD.radius;
  // Lathed profiles create a softened lip instead of a razor-thin plane.
  const profile = [
    [0, -0.8],
    [radius - 0.7, -0.8],
    [radius - 0.25, -0.68],
    [radius + 0.06, -0.4],
    [radius + 0.08, -0.1],
    [radius, 0.035],
    [radius - 0.13, WORLD.groundY],
  ];
  const soil = new THREE.Mesh(
    new THREE.LatheGeometry(
      profile.map(([x, y]) => new THREE.Vector2(x, y)),
      128,
    ),
    clay(P.soil),
  );
  soil.receiveShadow = true;
  soil.castShadow = true;
  group.add(soil);
  const lipProfile = [
    [radius - 0.23, 0.035],
    [radius - 0.08, 0.04],
    [radius - 0.03, 0.07],
    [radius - 0.07, 0.115],
    [radius - 0.16, WORLD.groundY + 0.005],
    [radius - 0.32, WORLD.groundY + 0.005],
  ];
  const lip = new THREE.Mesh(
    new THREE.LatheGeometry(
      lipProfile.map(([x, y]) => new THREE.Vector2(x, y)),
      128,
    ),
    clay(P.grass),
  );
  lip.receiveShadow = true;
  group.add(lip);
  const geometry = new THREE.CircleGeometry(radius - 0.15, 128, 0, Math.PI * 2);
  geometry.rotateX(-Math.PI / 2);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = P.grass;
  ctx.fillRect(0, 0, 512, 512);
  const rng = seededRandom(51);
  // Deliberately broad, low-contrast colour pooling; no photographic noise.
  for (let i = 0; i < 90; i++) {
    const x = rng() * 512,
      y = rng() * 512,
      r = 25 + rng() * 80;
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
    gradient.addColorStop(0, i % 2 ? "#91b86240" : "#d1dc8c40");
    gradient.addColorStop(1, "#a5c66f00");
    ctx.fillStyle = gradient;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const top = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ map: texture, roughness: 1 }),
  );
  top.position.y = WORLD.groundY;
  top.receiveShadow = true;
  group.add(top);
  return group;
}

function addGrass(root, random) {
  const bladeGeometry = new THREE.ConeGeometry(1, 1, 5, 1);
  bladeGeometry.translate(0, 0.5, 0);
  const count = 1800;
  const grass = new THREE.InstancedMesh(
    bladeGeometry,
    clay(P.grassDark),
    count,
  );
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  let index = 0;
  while (index < count) {
    const x = (random() - 0.5) * 28,
      z = (random() - 0.5) * 28;
    if (Math.hypot(x, z) > WORLD.radius - 0.55 || Math.hypot(x, z) < 1.45)
      continue;
    const h = 0.09 + random() * 0.12;
    for (let j = 0; j < 3 && index < count; j++) {
      dummy.position.set(
        x + (j - 1) * 0.055,
        WORLD.groundY,
        z + random() * 0.06,
      );
      dummy.rotation.set(
        (random() - 0.5) * 0.6,
        random() * 6.28,
        (j - 1) * 0.28,
      );
      dummy.scale.set(
        0.025 + random() * 0.012,
        h * (0.7 + random() * 0.4),
        0.026,
      );
      dummy.updateMatrix();
      grass.setMatrixAt(index, dummy.matrix);
      color.set(j === 1 ? "#a0bd67" : "#86ab58");
      color.offsetHSL(0, 0, random() * 0.035);
      grass.setColorAt(index, color);
      index++;
    }
  }
  grass.receiveShadow = true;
  root.add(grass);
}

function addFlowers(root, random) {
  const centers = [
    [-4, -2, 9],
    [3.5, -4.5, 8],
    [4, 2.8, 6],
    [-3.3, 5, 8],
    [8, 5.5, 8],
    [-8, -1, 7],
    [0.8, -9, 8],
  ];
  const positions = [];
  centers.forEach(([cx, cz, n], cluster) => {
    for (let i = 0; i < n; i++)
      positions.push({
        x: cx + (random() - 0.5) * 2.1,
        z: cz + (random() - 0.5) * 1.9,
        h: 0.16 + random() * 0.16,
        color: cluster % 3,
        phase: random() * 6.28,
      });
  });
  const dummy = new THREE.Object3D();
  const petals = new THREE.InstancedMesh(
    shapes.smallSphere,
    clay(P.ivory),
    positions.length * 5,
  );
  const hearts = new THREE.InstancedMesh(
    shapes.smallSphere,
    clay(P.gold),
    positions.length,
  );
  const stems = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(1, 1, 1, 5),
    clay("#7f9f4d"),
    positions.length,
  );
  const flowerColors = [P.ivory, "#efd58a", "#e8a18c"];
  positions.forEach((p, i) => {
    dummy.position.set(p.x, WORLD.groundY + p.h / 2, p.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(0.016, p.h, 0.016);
    dummy.updateMatrix();
    stems.setMatrixAt(i, dummy.matrix);
    for (let j = 0; j < 5; j++) {
      const a = (j * Math.PI * 2) / 5 + p.phase;
      dummy.position.set(
        p.x + Math.cos(a) * 0.076,
        WORLD.groundY + p.h,
        p.z + Math.sin(a) * 0.076,
      );
      dummy.rotation.set(0, -a, 0);
      dummy.scale.set(0.082, 0.032, 0.046);
      dummy.updateMatrix();
      petals.setMatrixAt(i * 5 + j, dummy.matrix);
      petals.setColorAt(i * 5 + j, new THREE.Color(flowerColors[p.color]));
    }
    dummy.position.set(p.x, WORLD.groundY + p.h + 0.021, p.z);
    dummy.scale.set(0.045, 0.029, 0.045);
    dummy.updateMatrix();
    hearts.setMatrixAt(i, dummy.matrix);
  });
  petals.receiveShadow = true;
  root.add(stems, petals, hearts);
}

function addClover(root, random) {
  const leaves = new THREE.InstancedMesh(
    shapes.smallSphere,
    clay("#8db463"),
    240,
  );
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 80; i++) {
    const angle = random() * 6.28,
      r = 2 + Math.sqrt(random()) * 11.4,
      x = Math.cos(angle) * r,
      z = Math.sin(angle) * r;
    for (let j = 0; j < 3; j++) {
      const a = (j * 6.28) / 3;
      dummy.position.set(
        x + Math.cos(a) * 0.07,
        WORLD.groundY + 0.02,
        z + Math.sin(a) * 0.07,
      );
      dummy.rotation.set(0, -a, 0);
      dummy.scale.set(0.09, 0.022, 0.055);
      dummy.updateMatrix();
      leaves.setMatrixAt(i * 3 + j, dummy.matrix);
    }
  }
  leaves.receiveShadow = true;
  root.add(leaves);
}

Object.assign(Guest, { createWorld });
})();
