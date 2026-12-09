(() => {
  "use strict";
  const Guest = window.Guest;
const { MOTION, WORLD } = Guest;

const damp = (from, to, rate, dt) =>
  from + (to - from) * (1 - Math.exp(-rate * dt));
function createMotion() {
  return { x: 0, z: 1.4, vx: 0, vz: 0, yaw: 0, speed: 0 };
}
function stepMotion(state, input, obstacles, dt) {
  dt = Math.max(0, Math.min(dt, 0.05));
  const magnitude = Math.min(1, Math.hypot(input.x, input.z));
  const length = Math.hypot(input.x, input.z) || 1;
  // Analogue joystick retains slow walking; keyboard diagonals stay normalized.
  const speed = (input.run ? MOTION.runSpeed : MOTION.walkSpeed) * magnitude;
  const rate = magnitude > 0.001 ? MOTION.acceleration : MOTION.deceleration;
  state.vx = damp(state.vx, (input.x / length) * speed, rate, dt);
  state.vz = damp(state.vz, (input.z / length) * speed, rate, dt);
  const oldX = state.x,
    oldZ = state.z;
  state.x += state.vx * dt;
  state.z += state.vz * dt;
  // Resolve overlapping circular obstacles repeatedly, then enforce the lawn edge.
  for (let pass = 0; pass < 3; pass++) {
    for (const obstacle of obstacles) {
      const dx = state.x - obstacle.x,
        dz = state.z - obstacle.z;
      const d = Math.hypot(dx, dz),
        min = obstacle.radius + WORLD.playerRadius;
      if (d < min) {
        const nx = d > 1e-6 ? dx / d : 1,
          nz = d > 1e-6 ? dz / d : 0;
        state.x = obstacle.x + nx * min;
        state.z = obstacle.z + nz * min;
        const inward = Math.min(0, state.vx * nx + state.vz * nz);
        state.vx -= inward * nx;
        state.vz -= inward * nz;
      }
    }
  }
  const limit = WORLD.radius - 0.6;
  const distance = Math.hypot(state.x, state.z);
  if (distance > limit) {
    const nx = state.x / distance,
      nz = state.z / distance;
    state.x = nx * limit;
    state.z = nz * limit;
    const outward = Math.max(0, state.vx * nx + state.vz * nz);
    state.vx -= outward * nx;
    state.vz -= outward * nz;
  }
  // Physical displacement drives the gait, so pushing a boundary doesn't moonwalk.
  state.speed = dt > 0 ? Math.hypot(state.x - oldX, state.z - oldZ) / dt : 0;
  if (magnitude > 0.05) {
    const desired = Math.atan2(input.x, input.z);
    const delta = Math.atan2(
      Math.sin(desired - state.yaw),
      Math.cos(desired - state.yaw),
    );
    state.yaw += delta * (1 - Math.exp(-MOTION.turnRate * dt));
  }
  if (Math.hypot(state.vx, state.vz) < 0.002 && magnitude === 0)
    state.vx = state.vz = 0;
  return state;
}

Object.assign(Guest, { createMotion, stepMotion });
})();
