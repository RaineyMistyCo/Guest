(() => {
  "use strict";
  const { THREE, Guest } = window;
  const { min, max, exp } = Math;

  // Keep the player and camera moving together, even while reversing. The
  // finite island lets the character travel across part of the screen without
  // changing the scale or hitting a hard threshold for camera movement.
  function axis(origin, reach) {
    let center = origin, target = origin, velocity = 0, gain = 1;
    function fit(halfExtent, clearance) {
      const space = max(0, halfExtent * 0.79 - clearance);
      gain = max(0.34, 1 - space / reach);
    }
    function track(value, dt) {
      if (dt > 0 && value === origin && center === origin && target === origin && velocity === 0) return center;
      // Absorb tiny movements near the starting point. Blend back to the
      // original framing before the player reaches the edge of the plaza.
      const offsetFromStart = value - origin;
      const radius = Math.abs(offsetFromStart);
      const t = min(1, max(0, (radius - 0.12) / 0.24));
      const lag = radius <= 0.12 ? radius : 0.12 + 0.12 * t * (2 - t);
      const recovery = THREE.MathUtils.smoothstep(radius, 0.36, 4);
      const next = origin + Math.sign(offsetFromStart) * gain * (radius - lag * (1 - recovery));
      if (next === target && center === target && velocity === 0) return center;
      if (dt <= 0) {
        center = target = next;
        velocity = 0;
        return center;
      }
      // Closed-form critically damped response to a *moving* target.
      // Integrating the ramp avoids a staircase of stationary frame targets.
      const rate = Guest.VIEW.followRate;
      const slope = (next - target) / dt;
      const offset = center - target + 2 * slope / rate;
      const change = (velocity - slope + rate * offset) * dt;
      const decay = exp(-rate * dt);
      center = next - 2 * slope / rate + (offset + change) * decay;
      velocity = slope + (velocity - slope - rate * change) * decay;
      target = next;
      // A stopped camera must not keep shifting every background pixel.
      if (slope === 0 && Math.abs(center-target) < 0.0005 && Math.abs(velocity) < 0.005) {
        center = target;
        velocity = 0;
      }
      return center;
    }
    return {fit,track};
  }

  function createFollowCamera() {
    const camera = new THREE.OrthographicCamera(-10,10,10,-10,0.1,100);
    const offset = new THREE.Vector3(0,18,21);
    const focus = new THREE.Vector3(0,0.80,1.4);
    camera.position.copy(focus).add(offset);
    camera.lookAt(focus);
    const horizontal = axis(0,Guest.WORLD.radius);
    const depth = axis(1.4,Guest.WORLD.radius+1.4);
    const pitchSin = offset.y / offset.length();
    let fixed = false, reset = true;

    function resize(width,height) {
      const aspect = max(1,width) / max(1,height);
      const halfHeight = fixed ? max(12.4,17.4/aspect) :
        min(8.6,max(Guest.VIEW.height,6.68/aspect));
      const halfWidth = halfHeight * aspect;
      horizontal.fit(halfWidth,0.78);
      depth.fit(halfHeight/pitchSin,1.55);
      camera.left = -halfWidth;
      camera.right = halfWidth;
      camera.top = halfHeight;
      camera.bottom = -halfHeight;
      camera.updateProjectionMatrix();
      reset = true;
    }
    function update(dt,state) {
      if (fixed) {
        focus.set(0,1.35,0.9);
      } else if (reset || dt > 0) {
        focus.x = horizontal.track(state.x,reset ? 0 : dt);
        focus.z = depth.track(state.z,reset ? 0 : dt);
        focus.y = 0.80;
      }
      reset = false;
      camera.position.copy(focus).add(offset);
    }
    function setFixed(value) { fixed = value; }
    return {camera,resize,update,setFixed};
  }
  Guest.createFollowCamera = createFollowCamera;
})();
