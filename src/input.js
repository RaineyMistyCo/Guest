(() => {
  "use strict";
  const Guest = window.Guest;

function createInput() {
  const keys = new Set();
  const joystick = document.querySelector("#joystick");
  const knob = document.querySelector("#joystick-knob");
  const runButton = document.querySelector("#run-button");
  let axis = { x: 0, z: 0 },
    joystickPointer = null,
    runPointer = null;
  const movementKeys = new Set([
    "KeyW",
    "KeyA",
    "KeyS",
    "KeyD",
    "ArrowUp",
    "ArrowDown",
    "ArrowLeft",
    "ArrowRight",
    "ShiftLeft",
    "ShiftRight",
  ]);
  function clearJoystick() {
    axis = { x: 0, z: 0 };
    joystickPointer = null;
    knob.style.transform = "";
    joystick.classList.remove("active");
  }
  function clearRun() {
    runPointer = null;
    runButton.classList.remove("active");
  }
  function clear() {
    keys.clear();
    clearJoystick();
    clearRun();
  }
  window.addEventListener("keydown", (e) => {
    if (e.target.closest("input,select,textarea,button:not(#view-mode):not(#orb-action)")) return;
    if (movementKeys.has(e.code)) {
      e.preventDefault();
      keys.add(e.code);
    }
  });
  window.addEventListener("keyup", (e) => keys.delete(e.code));
  window.addEventListener("blur", clear);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) clear();
  });
  function moveStick(e) {
    if (e.pointerId !== joystickPointer) return;
    const rect = joystick.getBoundingClientRect();
    let x = e.clientX - rect.left - rect.width / 2,
      z = e.clientY - rect.top - rect.height / 2;
    const radius = rect.width * 0.31;
    const length = Math.hypot(x, z),
      scale = length > radius ? radius / length : 1;
    x *= scale;
    z *= scale;
    const strength = Math.min(1, length / radius);
    const deadZone = 0.12;
    const value =
      strength < deadZone ? 0 : (strength - deadZone) / (1 - deadZone);
    const norm = Math.hypot(x, z) || 1;
    axis = { x: (x / norm) * value, z: (z / norm) * value };
    knob.style.transform = `translate(${x}px,${z}px)`;
  }
  joystick.addEventListener("pointerdown", (e) => {
    if (joystickPointer !== null) return;
    e.preventDefault();
    joystickPointer = e.pointerId;
    joystick.setPointerCapture(e.pointerId);
    joystick.classList.add("active");
    moveStick(e);
  });
  joystick.addEventListener("pointermove", moveStick);
  ["pointerup", "pointercancel", "lostpointercapture"].forEach((event) =>
    joystick.addEventListener(event, (e) => {
      if (e.pointerId === joystickPointer) clearJoystick();
    }),
  );
  runButton.addEventListener("pointerdown", (e) => {
    if (runPointer !== null) return;
    e.preventDefault();
    runPointer = e.pointerId;
    runButton.setPointerCapture(e.pointerId);
    runButton.classList.add("active");
  });
  ["pointerup", "pointercancel", "lostpointercapture"].forEach((event) =>
    runButton.addEventListener(event, (e) => {
      if (e.pointerId === runPointer) clearRun();
    }),
  );
  return {
    sample() {
      const x =
        Number(keys.has("KeyD") || keys.has("ArrowRight")) -
        Number(keys.has("KeyA") || keys.has("ArrowLeft"));
      const z =
        Number(keys.has("KeyS") || keys.has("ArrowDown")) -
        Number(keys.has("KeyW") || keys.has("ArrowUp"));
      return {
        x: x || z ? x : axis.x,
        z: x || z ? z : axis.z,
        run:
          runPointer !== null ||
          keys.has("ShiftLeft") ||
          keys.has("ShiftRight"),
      };
    },
    clear,
  };
}

Object.assign(Guest, { createInput });
})();
