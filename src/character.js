(() => {
  "use strict";
  const THREE = window.THREE;
  const Guest = window.Guest;
  const { clay, ellipsoid, contactShadow, batchMeshes, shapes, normalizeCharacterParameters } = Guest;
  const sharedGeometry = new Set(Object.values(shapes));

  // One model factory for the world and the workbench. The feet are at local Y=0.
  function createCharacter(scene, initialParameters = {}) {
    const root = new THREE.Group();
    root.name = "resident";
    scene.add(root);
    const shadow = contactShadow(root, 0.68, 0.24);
    let parameters = normalizeCharacterParameters(initialParameters);
    let parts = null;
    let phase = 0;
    let gait = 0;
    const geometries = new Set();
    const materials = new Map();

    function material(color, roughness = 0.82) {
      const key = `${color}:${roughness}`;
      if (!materials.has(key)) materials.set(key, clay(color, roughness, false));
      return materials.get(key);
    }

    function own(geometry) {
      geometries.add(geometry);
      return geometry;
    }

    function curve(parent, points, thickness, mat) {
      const path = new THREE.QuadraticBezierCurve3(...points.map(point => new THREE.Vector3(...point)));
      const mesh = new THREE.Mesh(own(new THREE.TubeGeometry(path, 12, thickness, 6, false)), mat);
      parent.add(mesh);
      return mesh;
    }

    function clearParts() {
      if (parts) parts.rig.removeFromParent();
      geometries.forEach(geometry => geometry.dispose());
      materials.forEach(mat => mat.dispose());
      geometries.clear();
      materials.clear();
    }

    function rebuild() {
      clearParts();
      const p = parameters;
      const rig = new THREE.Group();
      rig.scale.y = p.height;
      root.add(rig);
      const skin = material(p.skinColor, 0.74);
      const hair = material(p.hairColor);
      const top = material(p.topColor);
      const bottom = material(p.bottomColor);
      const ivory = material("#f5eed7");
      const width = p.build;
      const limbWidth = Math.pow(width, 0.4);

      const hips = new THREE.Group();
      hips.position.y = 0.49;
      rig.add(hips);
      ellipsoid(hips, bottom, [0, 0.06, 0], [0.29 * width, 0.19, 0.23 * width]);

      const torso = new THREE.Group();
      torso.position.y = 0.68;
      rig.add(torso);
      ellipsoid(torso, top, [0, 0.14, 0], [0.33 * width, 0.37, 0.24 * width]);
      ellipsoid(torso, ivory, [0, 0.37, 0.182 * width], [0.14, 0.045, 0.07]);

      if (p.outfit === "overalls") {
        ellipsoid(torso, bottom, [0, 0.035, 0.21 * width], [0.235 * width, 0.23, 0.045]);
        for (const side of [-1, 1]) {
          ellipsoid(torso, bottom, [side * 0.155 * width, 0.22, 0.202 * width], [0.038, 0.18, 0.035]);
          ellipsoid(torso, material("#e1bb68"), [side * 0.155 * width, 0.17, 0.247 * width], [0.022, 0.022, 0.012], "smallSphere");
        }
      } else if (p.outfit === "sweater") {
        ellipsoid(torso, top, [0, -0.08, 0], [0.335 * width, 0.06, 0.242 * width]);
        for (let i = 0; i < 3; i++) ellipsoid(torso, ivory, [0, 0.24 - i * 0.105, 0.245 * width], [0.018, 0.018, 0.013], "smallSphere");
      } else {
        const pocket = ellipsoid(torso, ivory, [-0.13 * width, 0.13, 0.215 * width], [0.065, 0.067, 0.018]);
        pocket.rotation.z = 0.06;
      }

      if (p.outfit === "dress") {
        const profile = [[0, 0.27], [0.35, 0.27], [0.39, 0.31], [0.38, 0.39], [0.30, 0.65], [0.25, 0.73]];
        const skirt = new THREE.Mesh(own(new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x * width, y)), 32)), top);
        skirt.castShadow = true;
        skirt.receiveShadow = true;
        rig.add(skirt);
        ellipsoid(rig, bottom, [0, 0.66, 0], [0.305 * width, 0.045, 0.242 * width]);
      }

      const head = new THREE.Group();
      head.position.y = 1.32;
      head.scale.set(p.headSize, p.headSize / p.height, p.headSize);
      rig.add(head);
      const face = new THREE.Group();
      const faceScale = { round: [1, 1, 1], oval: [0.92, 1.1, 1], softSquare: [1, 0.98, 1], wide: [1.1, 0.94, 1.02] }[p.faceShape];
      face.scale.set(...faceScale);
      head.add(face);

      const skull = ellipsoid(face, skin, [0, 0, 0], [0.445, 0.43, 0.39]);
      if (p.faceShape === "softSquare") {
        const geometry = own(shapes.sphere.clone());
        const positions = geometry.attributes.position;
        for (let i = 0; i < positions.count; i++) {
          const soften = n => Math.sign(n) * Math.pow(Math.abs(n), 0.8);
          positions.setXYZ(i, soften(positions.getX(i)), soften(positions.getY(i)), soften(positions.getZ(i)));
        }
        geometry.computeVertexNormals();
        geometry.computeBoundingSphere();
        skull.geometry = geometry;
      }
      for (const side of [-1, 1]) {
        ellipsoid(face, skin, [side * 0.436, -0.015, 0], [0.08, 0.115, 0.085]);
        ellipsoid(face, material("#d8957e"), [side * 0.479, -0.015, 0.035], [0.022, 0.054, 0.034], "smallSphere");
      }
      buildHair(face, p.hairStyle, hair, ivory);
      buildFace(face, p, skin, hair);

      const arms = [];
      const legs = [];
      for (const side of [-1, 1]) {
        const arm = new THREE.Group();
        arm.position.set(side * 0.325 * width, 0.92, 0);
        arm.rotation.z = side * 0.12;
        rig.add(arm);
        const longSleeve = p.outfit === "sweater";
        ellipsoid(arm, top, [side * 0.015, longSleeve ? -0.17 : -0.065, 0], [0.125 * limbWidth, longSleeve ? 0.27 : 0.16, 0.135 * limbWidth]);
        if (!longSleeve) ellipsoid(arm, skin, [side * 0.035, -0.24, 0.01], [0.09 * limbWidth, 0.19, 0.095]);
        ellipsoid(arm, skin, [side * 0.035, -0.37, 0.015], [0.105 * limbWidth, 0.115, 0.1]);
        arms.push(arm);

        const leg = new THREE.Group();
        leg.position.set(side * 0.145 * (0.9 + width * 0.1), 0.49, 0);
        rig.add(leg);
        const longPants = p.outfit === "overalls";
        ellipsoid(leg, bottom, [0, longPants ? -0.15 : -0.035, 0], [0.135 * limbWidth, longPants ? 0.24 : 0.15, 0.15]);
        if (!longPants) ellipsoid(leg, skin, [0, -0.21, 0], [0.092 * limbWidth, 0.15, 0.09]);
        ellipsoid(leg, ivory, [0, -0.295, 0.01], [0.1, 0.08, 0.1]);
        ellipsoid(leg, material(p.shoeColor), [0, -0.355, 0.045], [0.133, 0.095, 0.19]);
        ellipsoid(leg, material("#d2c6a8"), [0, -0.43, 0.045], [0.134, 0.06, 0.18]);
        legs.push(leg);
      }

      const joints = [];
      rig.traverse(object => { if (object.isGroup) joints.push(object); });
      joints.forEach(joint => batchMeshes(joint));
      rig.traverse(object => {
        if (object.isMesh && !sharedGeometry.has(object.geometry)) geometries.add(object.geometry);
      });
      parts = { rig, head, torso, hips, arms, legs };
    }

    function buildHair(face, style, hair, accent) {
      const cap = new THREE.Mesh(own(new THREE.SphereGeometry(1, 24, 16, 0, Math.PI * 2, 0, 1.45)), hair);
      cap.position.set(0, 0.105, -0.028);
      cap.scale.set(0.463, 0.405, 0.407);
      cap.castShadow = true;
      cap.receiveShadow = true;
      face.add(cap);
      ellipsoid(face, hair, [0, 0.09, -0.18], [0.44, 0.31, 0.25]);

      if (style === "curly") {
        for (let i = 0; i < 9; i++) {
          const a = i / 9 * Math.PI * 2;
          ellipsoid(face, hair, [Math.cos(a) * 0.32, 0.29 + Math.sin(a) * 0.065, Math.sin(a) * 0.25], [0.19, 0.18, 0.18]);
        }
        for (const side of [-1, 1]) {
          for (let i = 0; i < 3; i++) ellipsoid(face, hair, [side * 0.405, 0.14 - i * 0.13, -0.025], [0.13, 0.14, 0.20]);
        }
      } else {
        const locks = style === "bob" || style === "long"
          ? [[-0.26, 0.25, 0.285, 0.19, 0.14, 0.12], [-0.06, 0.27, 0.32, 0.18, 0.13, 0.12], [0.15, 0.25, 0.30, 0.18, 0.13, 0.13]]
          : [[-0.26, 0.27, 0.245, 0.2, 0.15, 0.15], [-0.07, 0.3, 0.29, 0.21, 0.145, 0.12], [0.14, 0.29, 0.27, 0.2, 0.15, 0.15], [0.33, 0.17, 0.18, 0.12, 0.20, 0.17]];
        locks.forEach(b => {
          const lock = ellipsoid(face, hair, b.slice(0, 3), b.slice(3));
          lock.rotation.z = -0.2;
        });
      }

      if (style === "bob" || style === "long") {
        const long = style === "long";
        ellipsoid(face, hair, [0, long ? -0.22 : -0.04, -0.16], [0.465, long ? 0.56 : 0.38, 0.27]);
        for (const side of [-1, 1]) ellipsoid(face, hair, [side * 0.408, long ? -0.22 : -0.06, 0.015], [0.105, long ? 0.43 : 0.31, 0.22]);
      } else if (style === "bun") {
        ellipsoid(face, accent, [0, 0.47, -0.08], [0.16, 0.05, 0.15]);
        ellipsoid(face, hair, [0, 0.59, -0.09], [0.205, 0.205, 0.19]);
        ellipsoid(face, hair, [-0.07, 0.65, 0.015], [0.12, 0.1, 0.09]);
      } else if (style === "pigtails") {
        for (const side of [-1, 1]) {
          ellipsoid(face, accent, [side * 0.445, -0.04, -0.07], [0.07, 0.07, 0.1]);
          ellipsoid(face, hair, [side * 0.535, -0.18, -0.09], [0.205, 0.29, 0.22]);
        }
      }
    }

    function buildFace(face, p, skin, hair) {
      const eyes = material(p.eyeColor, 0.48);
      const dark = material("#362c29", 0.55);
      const highlight = material("#fff7e6", 0.5);
      // Place features on the actual face surface, including the rounded square.
      function front(x, y) {
        const exponent = p.faceShape === "softSquare" ? 0.8 : 1;
        const nx = Math.pow(Math.abs(x / 0.445), 1 / exponent);
        const ny = Math.pow(Math.abs(y / 0.43), 1 / exponent);
        return 0.39 * Math.pow(Math.max(0, 1 - nx * nx - ny * ny), exponent / 2);
      }
      const point = (x, y, lift = 0.004) => [x, y, front(x, y) + lift];
      for (const side of [-1, 1]) {
        const x = side * 0.165 * p.eyeSpacing;
        const size = p.eyeSize;
        const z = front(x, 0.012);
        if (p.eyeStyle === "smile" || p.eyeStyle === "sleepy") {
          const bend = p.eyeStyle === "smile" ? 0.06 : -0.025;
          curve(face, [point(x - 0.05 * size, 0.015), point(x, 0.015 + bend, 0.015), point(x + 0.05 * size, 0.015)], 0.012, eyes);
        } else if (p.eyeStyle === "round") {
          ellipsoid(face, highlight, [x, 0.012, z + 0.002], [0.065 * size, 0.076 * size, 0.03]);
          ellipsoid(face, eyes, [x, 0.008, z + 0.028], [0.041 * size, 0.057 * size, 0.02]);
          ellipsoid(face, dark, [x, 0.008, z + 0.044], [0.023 * size, 0.036 * size, 0.01]);
          ellipsoid(face, highlight, [x - 0.014, 0.033, z + 0.055], [0.012, 0.015, 0.005], "smallSphere");
        } else {
          ellipsoid(face, eyes, [x, 0.012, z + 0.002], [0.035 * size, 0.049 * size, 0.021]);
          ellipsoid(face, highlight, [x - 0.009, 0.03, z + 0.020], [0.009, 0.012, 0.005], "smallSphere");
        }

        if (p.blush > 0.01) ellipsoid(face, material("#dc9786"), point(side * 0.275, -0.082, 0.002), [0.07 * p.blush, 0.04 * p.blush, 0.015]);
        const y = p.browStyle === "arched" ? 0.145 : 0.122;
        if (p.browStyle === "straight") {
          ellipsoid(face, hair, point(x, y), [0.058, 0.013, 0.016]);
        } else {
          curve(face, [point(x - 0.051, y - 0.007), point(x, y + (p.browStyle === "arched" ? 0.04 : 0.019), 0.012), point(x + 0.051, y - 0.007)], 0.011, hair);
        }
      }
      ellipsoid(face, skin, point(0, -0.06, 0.003), [0.052 * p.noseSize, 0.045 * p.noseSize, 0.045 * p.noseSize]);
      const mouth = material("#98624e");
      if (p.mouthStyle === "grin") {
        const z = front(0, -0.139);
        ellipsoid(face, mouth, [0, -0.139, z + 0.003], [0.082, 0.048, 0.02]);
        ellipsoid(face, highlight, [0, -0.13, z + 0.021], [0.066, 0.025, 0.009]);
      } else {
        curve(face, [point(-0.055, -0.13), point(0, p.mouthStyle === "smile" ? -0.172 : -0.132, 0.015), point(0.055, -0.13)], 0.009, mouth);
      }
    }

    rebuild();

    return {
      root,
      getParameters() { return { ...parameters }; },
      setParameters(value) {
        parameters = normalizeCharacterParameters(value);
        rebuild();
      },
      update(dt, time, speed = 0, reducedMotion = false) {
        const { rig, head, torso, hips, arms, legs } = parts;
        gait = THREE.MathUtils.damp(gait, speed > 0.04 ? Math.min(speed / 2.15, 1) : 0, 12, dt);
        const run = THREE.MathUtils.smoothstep(speed, 2.25, 3.9);
        phase += dt * (7.8 + run * 4.5) * Math.min(speed / 2.15, 1.3);
        const stride = Math.sin(phase) * gait;
        legs[0].rotation.x = stride * (0.56 + run * 0.27);
        legs[1].rotation.x = -stride * (0.56 + run * 0.27);
        arms[0].rotation.x = -stride * (0.42 + run * 0.32);
        arms[1].rotation.x = stride * (0.42 + run * 0.32);
        arms[0].rotation.z = -0.1 - run * 0.08;
        arms[1].rotation.z = 0.1 + run * 0.08;
        const bounce = Math.abs(Math.sin(phase)) * (0.035 + run * 0.05) * gait;
        rig.position.y = bounce + (reducedMotion ? 0 : Math.sin(time * 2.4) * 0.009 * (1 - gait));
        rig.rotation.x = THREE.MathUtils.damp(rig.rotation.x, run * 0.13, 10, dt);
        torso.rotation.z = stride * 0.025;
        hips.rotation.y = -stride * 0.04;
        head.rotation.z = reducedMotion ? 0 : -stride * 0.025;
        head.rotation.x = THREE.MathUtils.damp(head.rotation.x, -run * 0.09, 8, dt);
        shadow.scale.setScalar((1 - bounce * 0.9) * (0.9 + parameters.build * 0.1));
      },
      dispose() {
        clearParts();
        shadow.geometry.dispose();
        shadow.material.map.dispose();
        shadow.material.dispose();
        root.removeFromParent();
      },
    };
  }

  Object.assign(Guest, { createCharacter });
})();
