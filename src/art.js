(() => {
  "use strict";
  const Guest = window.Guest;
const THREE = window.THREE;
const { mergeGeometries } = THREE;

// All assets share these soft, non-metallic clay materials and reusable geometries.
const materials = new Map();
function clay(color, roughness = 0.82, shared = true) {
  if (!shared) return new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 });
  const key = `${color}:${roughness}`;
  if (!materials.has(key))
    materials.set(
      key,
      new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 }),
    );
  return materials.get(key);
}
const shapes = {
  sphere: new THREE.SphereGeometry(1, 24, 16),
  smallSphere: new THREE.SphereGeometry(1, 8, 6),
  capsule: new THREE.CapsuleGeometry(1, 1, 4, 12),
};
function ellipsoid(
  parent,
  material,
  position,
  scale,
  detail = "sphere",
) {
  const mesh = new THREE.Mesh(shapes[detail], material);
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
function contactShadow(parent, radius, opacity = 0.2) {
  // A procedural radial texture supplies soft contact at the soles and tree roots.
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d");
  const gradient = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  gradient.addColorStop(0, `rgba(48,62,28,${opacity})`);
  gradient.addColorStop(0.5, `rgba(48,62,28,${opacity * 0.55})`);
  gradient.addColorStop(1, "rgba(48,62,28,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.009;
  parent.add(mesh);
  return mesh;
}

// Merge at asset creation, before the first render. Keep the code-readable parts
// above, but submit shared materials in fewer draw calls. Animated groups remain
// separate; instanced vegetation and transparent contact shadows are untouched.
function batchMeshes(root, recursive = false) {
  root.updateWorldMatrix(true, true);
  const inverse = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const batches = new Map();
  function collect(object) {
    if (object !== root && object.userData.animated) return;
    if (
      object.isMesh &&
      !object.isInstancedMesh &&
      !Array.isArray(object.material) &&
      !object.material.transparent
    ) {
      const key = `${object.material.uuid}:${object.castShadow}:${object.receiveShadow}`;
      if (!batches.has(key)) batches.set(key, []);
      batches.get(key).push(object);
    }
    if (recursive || object === root)
      for (const child of object.children) collect(child);
  }
  collect(root);
  for (const meshes of batches.values()) {
    if (meshes.length < 2) continue;
    const geometries = meshes.map((mesh) =>
      mesh.geometry
        .clone()
        .applyMatrix4(
          new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld),
        ),
    );
    const geometry = mergeGeometries(geometries, false);
    geometries.forEach((g) => g.dispose());
    if (!geometry) continue;
    const merged = new THREE.Mesh(geometry, meshes[0].material);
    merged.castShadow = meshes[0].castShadow;
    merged.receiveShadow = meshes[0].receiveShadow;
    meshes.forEach((mesh) => mesh.removeFromParent());
    root.add(merged);
  }
}

Object.assign(Guest, { clay, shapes, ellipsoid, contactShadow, batchMeshes });
})();
