(() => {
  "use strict";
  const Guest = window.Guest;
const THREE = window.THREE;
const { VIEW } = Guest;

function createFollowCamera() {
  const camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 150);
  const focus = new THREE.Vector3(0, 0.45, 1.4);
  const target = new THREE.Vector3();
  const offset = new THREE.Vector3(0, 16, 21);

  function place() {
    camera.position.copy(focus).add(offset);
    camera.lookAt(focus);
  }
  place();

  return {
    camera,
    resize(width, height) {
      const aspect = width / height;
      const halfHeight = VIEW.height * (aspect < 0.8 ? 1.12 : 1);
      camera.left = -halfHeight * aspect;
      camera.right = halfHeight * aspect;
      camera.top = halfHeight;
      camera.bottom = -halfHeight;
      camera.updateProjectionMatrix();
    },
    update(dt, state, reducedMotion) {
      target.set(
        state.x + state.vx * VIEW.lookAhead,
        0.45,
        state.z + state.vz * VIEW.lookAhead,
      );
      focus.lerp(
        target,
        1 - Math.exp(-(reducedMotion ? 8 : VIEW.followRate) * dt),
      );
      place();
    },
  };
}

Object.assign(Guest, { createFollowCamera });
})();
